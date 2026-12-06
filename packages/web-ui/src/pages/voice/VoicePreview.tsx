import { AudioPlayer, DEFAULT_WAVEFORM_PEAKS } from "@fishaudio/design/audio-player";
import { Button } from "@fishaudio/design/button";
import { Skeleton } from "@fishaudio/design/skeleton";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo, useRef, useState } from "react";

import { fetchAuthenticatedAudioBlobUrl, type Language } from "../../lib/api";
import { useAudioPeaks } from "../../lib/audio";
import { bodyClass, descriptionClass, hintClass, LANGUAGE_LABEL } from "./voice-shared";

/** The two sample calls made from a cloned voice, one per language. */
export interface PreviewSamples {
  en: string | null;
  es: string | null;
}

const SOURCE_BARS = 120;
/** Play button, time readout, gaps and padding inside the player pill. */
const PLAYER_CHROME_PX = 148;
const BAR_PITCH_PX = 6;

/** Reduces (or stretches) a peak series to `count` bars, keeping each group's loudest value. */
export function fitPeaks(peaks: readonly number[], count: number): number[] {
  if (peaks.length === 0 || count <= 0) return [];
  return Array.from({ length: count }, (_, index) => {
    const from = Math.floor((index * peaks.length) / count);
    const to = Math.max(from + 1, Math.floor(((index + 1) * peaks.length) / count));
    let top = 0;
    for (let i = from; i < to && i < peaks.length; i += 1) top = Math.max(top, peaks[i]);
    return top;
  });
}

/** How many waveform bars fit the player at its current width (the pill does not clip). */
function useBarCount(): [(node: HTMLDivElement | null) => void, number] {
  const [width, setWidth] = useState(0);
  const observer = useRef<ResizeObserver | null>(null);
  const ref = useCallback((node: HTMLDivElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!node) return;
    setWidth(node.clientWidth);
    observer.current = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) setWidth(entry.contentRect.width);
    });
    observer.current.observe(node);
  }, []);
  const fitting = Math.floor((width - PLAYER_CHROME_PX) / BAR_PITCH_PX);
  return [ref, width > 0 ? Math.max(24, Math.min(SOURCE_BARS, fitting)) : 48];
}

/**
 * One sample in the waveform player. The sample is fetched with the session's
 * credentials first, so it plays from a local URL on any deployment.
 */
export function PreviewPlayer({ sampleUrl, language }: { sampleUrl: string; language: Language }) {
  const audio = useQuery({
    queryKey: ["voice-sample-audio", sampleUrl],
    queryFn: () => fetchAuthenticatedAudioBlobUrl(sampleUrl),
    staleTime: Infinity,
    // The local URL pins the audio in memory; kept, each sample is held once, not once per visit.
    gcTime: Infinity,
    retry: false,
  });
  const [playing, setPlaying] = useState(false);
  const [ref, bars] = useBarCount();
  const measured = useAudioPeaks(audio.data, SOURCE_BARS);
  const peaks = useMemo(() => fitPeaks(measured ?? DEFAULT_WAVEFORM_PEAKS, bars), [measured, bars]);
  const name = LANGUAGE_LABEL[language];

  if (audio.isPending) {
    return (
      <div role="status" aria-busy="true" aria-label="Loading preview">
        <Skeleton height={48} rounded="full" />
      </div>
    );
  }
  if (audio.isError || !audio.data) {
    return (
      <div className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1">
        <p role="alert" className={descriptionClass}>
          The {name} preview could not be loaded.
        </p>
        <Button variant="ghost" size="32" onClick={() => void audio.refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  return (
    <div ref={ref} className="min-w-0">
      <AudioPlayer
        src={audio.data}
        peaks={peaks}
        buttonVariant="strong"
        playing={playing}
        onPlayingChange={setPlaying}
        playLabel={`Play the ${name} preview`}
        pauseLabel={`Pause the ${name} preview`}
        seekLabel={`Seek the ${name} preview`}
      />
    </div>
  );
}

/** The player for the chosen language, or a quiet line when that sample does not exist. */
export function PreviewBody({
  samples,
  language,
  scenario,
}: {
  samples: PreviewSamples;
  language: Language;
  scenario?: string | null;
}) {
  const sampleUrl = samples[language];
  return (
    <div className="flex flex-col gap-3">
      {sampleUrl ? (
        // Keyed by language: switching unmounts the playing sample, which stops it.
        <PreviewPlayer key={language} sampleUrl={sampleUrl} language={language} />
      ) : (
        <p className={`flex min-h-12 items-center ${descriptionClass}`}>
          There is no {LANGUAGE_LABEL[language]} preview for this voice yet.
        </p>
      )}
      <div className="space-y-0.5">
        {scenario ? <p className={bodyClass}>{scenario}</p> : null}
        <p className={hintClass}>You are the caller; the other voice is the assistant.</p>
      </div>
    </div>
  );
}

export function PreviewSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading preview"
      className="flex flex-col gap-2"
    >
      <Skeleton height={48} rounded="full" />
      <Skeleton height={12} rounded="4" className="w-2/3" />
    </div>
  );
}
