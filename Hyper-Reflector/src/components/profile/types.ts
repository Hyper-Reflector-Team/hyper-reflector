import type { UserTitleData } from "../../types";
import type { CharacterStats } from "../stats/superArts";

export type PlayerStats = {
  totalWins?: number;
  totalLosses?: number;
  totalGames?: number;
  longestWinStreak?: number;
  winStreak?: number;
  accountElo?: number;
  characters?: Record<string, CharacterStats>;
};

export type MatchCharEntry = { char: string | null; super?: number | null };

/** Only there while the recording is kept and finished. */
export type MatchReplayInfo = { id: number; views: number; size?: number };

export type PlayerMatch = {
  id?: string;
  sessionId?: string;
  timestamp?: number;
  player1Name?: string;
  player2Name?: string;
  player1Uid?: string;
  player2Uid?: string;
  p1Wins?: number;
  p2Wins?: number;
  unconfirmedGames?: number;
  replay?: MatchReplayInfo;
  // legacy single-value fields (old sessions)
  player1Char?: string;
  player2Char?: string;
  player1Super?: number;
  player2Super?: number;
  // new array fields (sessions after the update)
  player1Chars?: MatchCharEntry[];
  player2Chars?: MatchCharEntry[];
};

export type ProfileData = {
  uid?: string;
  userName?: string;
  tag?: string;
  accountElo?: number;
  countryCode?: string;
  userTitle?: UserTitleData;
  userProfilePic?: string;
  knownAliases?: string[];
  winStreak?: number;
  longestWinStreak?: number;
  gravEmail?: string;
  createdAt?: number;
  assignedFlairs?: UserTitleData[];
  isModerator?: boolean;
  /** Only there when an owner is looking. */
  isPriority?: boolean;
  isOwner?: boolean;
  /** Only there when an owner or moderator is looking. */
  moderation?: { canModerate: boolean };
};

export type MatchGame = {
  game?: number;
  matchData?: { raw?: string };
  result?: string;
  player1Char?: string;
  player2Char?: string;
  player1Super?: number;
  player2Super?: number;
  unconfirmed?: boolean;
};

export type MatchDetail = {
  matches?: MatchGame[];
  player1Name?: string;
  player2Name?: string;
};
