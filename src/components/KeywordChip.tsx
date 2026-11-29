import type { Keyword } from "@shared/rubric";
import type { KeywordState } from "@/lib/store";
import { PixelIcon } from "./PixelIcon";

const STATE_LABEL: Record<KeywordState, string> = { idle: "not yet said", hit: "just said", verified: "verified", flagged: "flagged, misused" };

export function KeywordChip({ keyword, state }: { keyword: Keyword; state: KeywordState }) {
  return (
    <span className="kw" data-state={state} role="listitem" aria-label={`${keyword.canonical}, weight ${keyword.weight} of 3, ${STATE_LABEL[state]}`}>
      {state === "verified" && <PixelIcon name="check" size={12} />}
      {state === "flagged" && <PixelIcon name="alert" size={12} />}
      {state === "hit" && <PixelIcon name="bolt" size={12} />}
      <span>{keyword.canonical}</span>
      <span className="pips" aria-hidden>
        {[1, 2, 3].map((n) => (
          <i key={n} className={n <= keyword.weight ? "" : "off"} />
        ))}
      </span>
    </span>
  );
}
