"use client";
import type { Player } from "@/hooks/usePlayer";
import { useT } from "@/hooks/useT";

const btn = "rounded border border-line px-2.5 py-1 font-mono text-[12px] text-fg hover:border-accent hover:text-accent disabled:opacity-40 disabled:hover:border-line disabled:hover:text-fg";

export function SimControls({
  player,
  onRandomize,
  onSave,
  onExport,
  extra,
}: {
  player: Player;
  onRandomize?: () => void;
  onSave?: () => void;
  onExport?: () => void;
  extra?: React.ReactNode;
}) {
  const { t } = useT();
  const p = player;
  return (
    <div className="flex flex-wrap items-center gap-1.5 border border-line bg-surface px-2 py-2">
      {p.playing ? (
        <button className={btn} onClick={p.pause} aria-label={t("Pause", "暂停")}>
          ❚❚ {t("Pause", "暂停")}
        </button>
      ) : (
        <button className={btn} onClick={p.play} disabled={p.length <= 1} aria-label={t("Play", "播放")}>
          ▶ {t("Play", "播放")}
        </button>
      )}
      <button className={btn} onClick={p.back} disabled={p.index === 0} aria-label={t("Step backward", "后退一步")}>
        ◀
      </button>
      <button className={btn} onClick={p.forward} disabled={p.atEnd} aria-label={t("Step forward", "前进一步")}>
        ▶︎|
      </button>
      <button className={btn} onClick={p.toEnd} disabled={p.atEnd} aria-label={t("Run to end", "运行到结束")}>
        ⇥
      </button>
      <button className={btn} onClick={p.reset} aria-label={t("Reset", "重置")}>
        ↺ {t("Reset", "重置")}
      </button>
      <label className="ml-1 flex items-center gap-1.5 font-mono text-[11px] text-muted">
        {t("speed", "速度")}
        <input type="range" min={1} max={30} value={p.speed} onChange={(e) => p.setSpeed(Number(e.target.value))} className="w-20" aria-label={t("Playback speed", "播放速度")} />
      </label>
      <span className="font-mono text-[11px] text-muted">
        {t("step", "步")} {p.index}/{Math.max(0, p.length - 1)}
      </span>
      <div className="ml-auto flex flex-wrap gap-1.5">
        {extra}
        {onRandomize && (
          <button className={btn} onClick={onRandomize}>
            ⚄ {t("Randomize", "随机")}
          </button>
        )}
        {onSave && (
          <button className={btn} onClick={onSave}>
            ✎ {t("Save experiment", "保存实验")}
          </button>
        )}
        {onExport && (
          <button className={btn} onClick={onExport}>
            ⤓ {t("Export", "导出")}
          </button>
        )}
      </div>
      <input
        type="range"
        min={0}
        max={Math.max(0, p.length - 1)}
        value={p.index}
        onChange={(e) => p.setIndex(Number(e.target.value))}
        className="mt-1 w-full"
        aria-label={t("Timeline", "时间轴")}
      />
    </div>
  );
}

export const buttonClass = btn;
export const btnActive = "rounded border border-accent bg-accent/10 px-2.5 py-1 font-mono text-[12px] text-accent";
export const selectClass = "rounded border border-line bg-surface px-2 py-1 font-mono text-[12px] text-fg";
