//! Decides from the last few minutes of checks whether a connection is steady enough to play on.
use serde::Serialize;
use std::collections::VecDeque;

/// One check every second, so this is three minutes.
const WINDOW: usize = 180;
const MIN_CHECKS: usize = 20;
const SPIKE_MS: f64 = 40.0;

/// How much counts as unstable. It has to drop under half of this to count as steady again.
const MAX_LOSS_PERCENT: f64 = 2.0;
const MAX_JITTER_MS: f64 = 10.0;
const MAX_SPIKE_PERCENT: f64 = 3.0;
/// One or two bad moments in three minutes are normal.
const MIN_BAD_CHECKS: usize = 3;

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Issue {
    Loss,
    Spikes,
    Jitter,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Quality {
    pub ms: f64,
    pub issue: Option<Issue>,
    pub loss_percent: f64,
    pub jitter_ms: f64,
}

#[derive(Default)]
pub struct Monitor {
    /// None for a check that got no answer in time.
    checks: VecDeque<Option<f64>>,
    is_unstable: bool,
}

fn one_decimal(value: f64) -> f64 {
    (value * 10.0).round() / 10.0
}

impl Monitor {
    pub fn add(&mut self, check: Option<f64>) {
        self.checks.push_back(check);
        if self.checks.len() > WINDOW {
            self.checks.pop_front();
        }
    }

    /// None while there's too little to go by, or when nothing answers at all.
    pub fn quality(&mut self) -> Option<Quality> {
        let times: Vec<f64> = self.checks.iter().flatten().copied().collect();
        if self.checks.len() < MIN_CHECKS || times.len() < MIN_CHECKS / 2 {
            return None;
        }
        let mut sorted = times.clone();
        sorted.sort_by(f64::total_cmp);
        let ms = sorted[sorted.len() / 2];

        let lost = self.checks.len() - times.len();
        let spikes = times.iter().filter(|time| **time > ms + SPIKE_MS).count();
        // Spikes are counted on their own, so a single one doesn't pass for jitter.
        let changes: Vec<f64> = times
            .windows(2)
            .map(|pair| (pair[1] - pair[0]).abs().min(SPIKE_MS))
            .collect();
        let jitter = changes.iter().sum::<f64>() / changes.len() as f64;
        let percent = |count: usize| count as f64 * 100.0 / self.checks.len() as f64;

        let leniency = if self.is_unstable { 0.5 } else { 1.0 };
        let is_bad = |count: usize, limit: f64| {
            count as f64 >= MIN_BAD_CHECKS as f64 * leniency && percent(count) >= limit * leniency
        };
        let issue = if is_bad(lost, MAX_LOSS_PERCENT) {
            Some(Issue::Loss)
        } else if is_bad(spikes, MAX_SPIKE_PERCENT) {
            Some(Issue::Spikes)
        } else if jitter >= MAX_JITTER_MS * leniency {
            Some(Issue::Jitter)
        } else {
            None
        };
        self.is_unstable = issue.is_some();
        Some(Quality {
            ms: one_decimal(ms),
            issue,
            loss_percent: one_decimal(percent(lost)),
            jitter_ms: one_decimal(jitter),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn after(checks: impl IntoIterator<Item = Option<f64>>) -> (Monitor, Option<Quality>) {
        let mut monitor = Monitor::default();
        checks.into_iter().for_each(|check| monitor.add(check));
        let quality = monitor.quality();
        (monitor, quality)
    }

    fn steady(count: usize) -> Vec<Option<f64>> {
        (0..count)
            .map(|i| Some(8.0 + (i % 3) as f64 * 0.2))
            .collect()
    }

    fn with_bad(count: usize, every: usize, bad: Option<f64>) -> Vec<Option<f64>> {
        let mut checks = steady(count);
        checks.iter_mut().step_by(every).for_each(|c| *c = bad);
        checks
    }

    #[test]
    fn a_steady_connection_has_no_issue() {
        let quality = after(steady(180)).1.unwrap();
        assert_eq!((quality.issue, quality.loss_percent), (None, 0.0));
        assert_eq!(quality.ms, 8.2);
    }

    #[test]
    fn waits_for_enough_checks() {
        assert_eq!(after(steady(19)).1, None);
        assert!(after(steady(20)).1.is_some());
        assert_eq!(after(vec![None; 60]).1, None);
    }

    #[test]
    fn one_or_two_bad_moments_are_fine() {
        assert_eq!(after(with_bad(30, 15, None)).1.unwrap().issue, None);
        assert_eq!(after(with_bad(30, 15, Some(200.0))).1.unwrap().issue, None);
    }

    #[test]
    fn names_what_is_wrong() {
        let loss = after(with_bad(180, 30, None)).1.unwrap();
        assert_eq!((loss.issue, loss.loss_percent), (Some(Issue::Loss), 3.3));
        let spikes = after(with_bad(180, 20, Some(90.0))).1.unwrap();
        assert_eq!(spikes.issue, Some(Issue::Spikes));
        let wobbly = (0..180).map(|i| Some(if i % 2 == 0 { 10.0 } else { 24.0 }));
        assert_eq!(after(wobbly).1.unwrap().issue, Some(Issue::Jitter));
    }

    #[test]
    fn does_not_flicker() {
        let (mut monitor, quality) = after(with_bad(180, 45, None));
        assert_eq!(quality.unwrap().issue, Some(Issue::Loss));
        // Half of the lost ones have left the window, which wouldn't be enough to start the warning.
        steady(80).into_iter().for_each(|check| monitor.add(check));
        assert_eq!(monitor.quality().unwrap().issue, Some(Issue::Loss));
        steady(71).into_iter().for_each(|check| monitor.add(check));
        assert_eq!(monitor.quality().unwrap().issue, None);
    }
}
