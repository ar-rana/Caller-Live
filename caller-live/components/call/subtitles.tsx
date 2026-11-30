"use client";

import * as React from "react";
import { useDataChannel } from "@livekit/components-react";

interface Subtitle {
  id: string;
  speakerName: string;
  sourceLang: string;
  text: string;
}

const MAX_LINES = 4;

/**
 * Latest subtitles in my language. The spoken translation arrives separately as
 * caller-hub's voice track for my language (played with the rest of the call audio).
 */
export function Subtitles() {
  const [lines, setLines] = React.useState<Subtitle[]>([]);

  useDataChannel("subtitle", (message) => {
    const subtitle = JSON.parse(
      new TextDecoder().decode(message.payload),
    ) as Subtitle;
    setLines((previous) => [...previous, subtitle].slice(-MAX_LINES));
  });

  if (!lines.length) return null;
  return (
    <div
      className="flex flex-col gap-1 rounded-xl border bg-muted/50 p-3 text-sm"
      aria-live="polite"
    >
      {lines.map((line) => (
        <p key={line.id}>
          <span className="font-medium">{line.speakerName}:</span> {line.text}
        </p>
      ))}
    </div>
  );
}
