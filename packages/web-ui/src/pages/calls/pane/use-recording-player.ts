import { useCallback, useEffect, useRef, useState } from "react";

import { resolveApiMediaUrl } from "../../../lib/api";

export interface PlayerTrack {
  /** One or more audio URLs belonging to the same speaker lane (e.g. speech + ambient bed). */
  urls: readonly string[];
  durationMs: number | null;
}

export interface RecordingPlayer {
  playing: boolean;
  /** The clock track is waiting for data. */
  buffering: boolean;
  /** Seconds from the start of the recording. */
  currentTime: number;
  /** Seconds; 0 until it is known. */
  duration: number;
  /** One flag per speaker lane, in lane order. */
  muted: boolean[];
  error: string | null;
  toggle(): void;
  pause(): void;
  seek(seconds: number): void;
  /** Seeks, then starts playing if it is not already. */
  playFrom(seconds: number): void;
  setMuted(index: number, muted: boolean): void;
}

/** A track further than this from the clock is pulled back in line. */
const MAX_DRIFT_SECONDS = 0.15;
const TICK_MS = 120;
const PLAY_ERROR = "The recording could not be played. Try again.";

function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

interface BoundAudio {
  audio: HTMLAudioElement;
  laneIndex: number;
}

/**
 * Plays the tracks of one recording as a single piece of audio. Each underlying
 * URL is its own audio element; they start together, the first one is the clock,
 * the others are re-aligned to it whenever they drift, and muting a lane mutes
 * every audio element in that lane together.
 */
export function useRecordingPlayer(tracks: PlayerTrack[]): RecordingPlayer {
  const key = tracks.map((track) => track.urls.join("\t")).join("\n");
  const laneCount = tracks.length;
  const entriesRef = useRef<BoundAudio[]>([]);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [mediaDuration, setMediaDuration] = useState(0);
  const [muted, setMutedState] = useState<boolean[]>([]);
  const [error, setError] = useState<string | null>(null);

  const reportedMs = Math.max(0, ...tracks.map((track) => track.durationMs ?? 0));
  const duration = reportedMs > 0 ? reportedMs / 1000 : mediaDuration;
  const durationRef = useRef(duration);
  durationRef.current = duration;

  useEffect(() => {
    const entries: BoundAudio[] = [];
    if (key) {
      key.split("\n").forEach((laneUrls, laneIndex) => {
        for (const rawUrl of laneUrls.split("\t")) {
          if (!rawUrl) continue;
          const target = resolveApiMediaUrl(rawUrl);
          const audio = new Audio();
          if (target.credentials) audio.crossOrigin = "use-credentials";
          audio.preload = "metadata";
          audio.src = target.url;
          entries.push({ audio, laneIndex });
        }
      });
    }
    const audios = entries.map((entry) => entry.audio);
    entriesRef.current = entries;
    setPlaying(false);
    setBuffering(false);
    setCurrentTime(0);
    setMediaDuration(0);
    setError(null);
    setMutedState(Array.from({ length: laneCount }, () => false));

    const clock = audios[0];
    if (!clock) return;

    const stopAll = () => {
      for (const audio of audios) audio.pause();
      setPlaying(false);
      setBuffering(false);
    };
    const onDuration = () => {
      if (Number.isFinite(clock.duration)) setMediaDuration(clock.duration);
    };
    const onEnded = () => {
      stopAll();
      for (const audio of audios) audio.currentTime = 0;
      setCurrentTime(0);
    };
    const onWaiting = () => setBuffering(true);
    const onFlowing = () => setBuffering(false);
    const onError = () => {
      stopAll();
      setError(PLAY_ERROR);
    };

    clock.addEventListener("loadedmetadata", onDuration);
    clock.addEventListener("durationchange", onDuration);
    clock.addEventListener("ended", onEnded);
    clock.addEventListener("waiting", onWaiting);
    clock.addEventListener("playing", onFlowing);
    clock.addEventListener("canplay", onFlowing);
    clock.addEventListener("error", onError);

    return () => {
      clock.removeEventListener("loadedmetadata", onDuration);
      clock.removeEventListener("durationchange", onDuration);
      clock.removeEventListener("ended", onEnded);
      clock.removeEventListener("waiting", onWaiting);
      clock.removeEventListener("playing", onFlowing);
      clock.removeEventListener("canplay", onFlowing);
      clock.removeEventListener("error", onError);
      for (const audio of audios) {
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
      }
      if (entriesRef.current === entries) entriesRef.current = [];
    };
  }, [key, laneCount]);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      const audios = entriesRef.current.map((entry) => entry.audio);
      const clock = audios[0];
      if (!clock) return;
      const time = clock.currentTime;
      for (const audio of audios.slice(1)) {
        const finished = audio.ended || (Number.isFinite(audio.duration) && time >= audio.duration);
        if (!finished && Math.abs(audio.currentTime - time) > MAX_DRIFT_SECONDS) {
          audio.currentTime = time;
        }
      }
      setCurrentTime(time);
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [playing]);

  const pause = useCallback(() => {
    for (const entry of entriesRef.current) entry.audio.pause();
    setPlaying(false);
    setBuffering(false);
  }, []);

  const play = useCallback(() => {
    const entries = entriesRef.current;
    const audios = entries.map((entry) => entry.audio);
    const clock = audios[0];
    if (!clock) return;
    setError(null);
    setPlaying(true);
    const time = clock.currentTime;
    audios.forEach((audio, index) => {
      if (index > 0 && Math.abs(audio.currentTime - time) > 0.01) audio.currentTime = time;
      let started: Promise<void> | undefined;
      try {
        started = audio.play();
      } catch (thrown) {
        started = Promise.reject(thrown);
      }
      // Browsers reject play() when autoplay is blocked or the file cannot be read.
      started?.catch((reason: unknown) => {
        if (index !== 0 || isAbort(reason) || entriesRef.current !== entries) return;
        for (const other of audios) other.pause();
        setPlaying(false);
        setBuffering(false);
        setError(PLAY_ERROR);
      });
    });
  }, []);

  const seek = useCallback((seconds: number) => {
    const entries = entriesRef.current;
    if (entries.length === 0) return;
    const limit = durationRef.current > 0 ? durationRef.current - 0.05 : Number.POSITIVE_INFINITY;
    const time = Math.max(0, Math.min(Number.isFinite(seconds) ? seconds : 0, limit));
    for (const entry of entries) entry.audio.currentTime = time;
    setCurrentTime(time);
  }, []);

  const toggle = useCallback(() => {
    if (playing) pause();
    else play();
  }, [playing, pause, play]);

  const playFrom = useCallback(
    (seconds: number) => {
      seek(seconds);
      if (!playing) play();
    },
    [playing, seek, play],
  );

  const setMuted = useCallback((index: number, next: boolean) => {
    const matches = entriesRef.current.filter((entry) => entry.laneIndex === index);
    if (matches.length === 0) return;
    for (const entry of matches) entry.audio.muted = next;
    setMutedState((prev) => prev.map((value, i) => (i === index ? next : value)));
  }, []);

  return { playing, buffering, currentTime, duration, muted, error, toggle, pause, seek, playFrom, setMuted };
}
