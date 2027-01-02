import { useEffect, useRef, useState } from "react";
import styled from "@emotion/styled";
import { Maximize, Volume1, Volume2, VolumeX } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useSettingsStore } from "../../state/store";
import { IconButton, Row, Slider, ownProps } from "../../ui";

const Frame = styled("div", ownProps("fill"))<{ fill: boolean }>`
  position: relative;
  width: 100%;
  ${({ fill }) => (fill ? "height: 100%;" : "aspect-ratio: 4 / 3;")}
  overflow: hidden;
  background: #000;
  border-radius: ${({ theme, fill }) => (fill ? 0 : theme.radius.md)};

  &:not(:hover):not(:focus-within) .controls { opacity: 0; }
  video { width: 100%; height: 100%; object-fit: contain; }
`;

const Controls = styled(Row)`
  position: absolute;
  right: ${({ theme }) => theme.space.sm};
  bottom: ${({ theme }) => theme.space.sm};
  padding: ${({ theme }) => theme.space.xs};
  background: rgb(0 0 0 / 60%);
  transition: opacity 0.15s;
  border-radius: ${({ theme }) => theme.radius.md};
`;

type StreamPlayerProps = {
  stream: MediaStream;
  startMuted?: boolean;
  /** Fills its container instead of keeping a 4:3 shape. */
  fill?: boolean;
};

export function StreamPlayer({ stream, startMuted = false, fill = false }: StreamPlayerProps) {
  const { t } = useTranslation();
  const volume = useSettingsStore((state) => state.streamVolume);
  const setVolume = useSettingsStore((state) => state.setStreamVolume);
  const [muted, setMuted] = useState(startMuted);
  const frame = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (video.current) video.current.srcObject = stream;
  }, [stream]);

  useEffect(() => {
    if (video.current) video.current.volume = volume;
  }, [volume]);

  const isSilent = muted || volume === 0;
  const toggleSound = () => {
    if (isSilent && volume === 0) setVolume(0.5);
    setMuted(!isSilent);
  };
  const changeVolume = (next: number) => {
    setVolume(next);
    setMuted(false);
  };

  const toggleFullscreen = () =>
    void (document.fullscreenElement ? document.exitFullscreen() : frame.current?.requestFullscreen());
  const SoundIcon = isSilent ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  return (
    <Frame ref={frame} fill={fill}>
      <video ref={video} autoPlay playsInline muted={muted} />
      <Controls className="controls">
        {stream.getAudioTracks().length > 0 && (
          <>
            <IconButton type="button" size="sm" aria-label={t(isSilent ? "stream.unmute" : "stream.mute")} onClick={toggleSound}>
              <SoundIcon size={14} />
            </IconButton>
            <Slider label={t("stream.volume")} min={0} max={1} step={0.05} value={muted ? 0 : volume} onChange={changeVolume} />
          </>
        )}
        <IconButton type="button" size="sm" aria-label={t("stream.fullscreen")} onClick={toggleFullscreen}>
          <Maximize size={14} />
        </IconButton>
      </Controls>
    </Frame>
  );
}
