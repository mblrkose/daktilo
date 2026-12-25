import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
  AMBIENCE_IDS,
  FONT_IDS,
  FONTS,
  INK_IDS,
  LIMITS,
  ORNAMENT_IDS,
  PAPERS,
  PAPER_IDS,
  SIZE_STEPS,
  type Settings,
  type SettingsPatch,
} from '../settings/types';
import type { Lang, Strings } from '../i18n';
import { inkColor, roomColor } from '../lib/colors';
import { Ornament } from './Ornament';
import { CloseButton } from './Toolbar';
import {
  IconFireplace,
  IconLamp,
  IconLeaf,
  IconMinus,
  IconPage,
  IconPen,
  IconPlus,
  IconRain,
  IconSilence,
  IconSound,
} from './icons';

type Tab = 'page' | 'lamp' | 'sound' | 'writing';

interface SettingsSheetProps {
  settings: Settings;
  lang: Lang;
  t: Strings;
  onChange: (patch: SettingsPatch) => void;
  onLangChange: (lang: Lang) => void;
  onClose: () => void;
}

function Block({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="set-block">
      <div className="set-label">
        <span>{label}</span>
        {hint && <small>{hint}</small>}
      </div>
      {children}
    </div>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="set-row">
      <div className="set-label">
        <span>{label}</span>
        {hint && <small>{hint}</small>}
      </div>
      <div className="set-control">{children}</div>
    </div>
  );
}

function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="switch"
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  );
}

function Slider({
  label,
  value,
  max,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  onChange: (v: number) => void;
}) {
  return (
    <input
      className="slider"
      type="range"
      min={0}
      max={max}
      step={1}
      value={value}
      aria-label={label}
      style={{ '--fill': `${(value / max) * 100}%` } as CSSProperties}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  );
}

function ambienceIcon(id: string) {
  if (id === 'fire') return <IconFireplace size={20} />;
  if (id === 'nature') return <IconLeaf size={20} />;
  if (id === 'rain') return <IconRain size={20} />;
  return <IconSilence size={20} />;
}

const TABS: { id: Tab; icon: ReactNode }[] = [
  { id: 'page', icon: <IconPage size={18} /> },
  { id: 'lamp', icon: <IconLamp size={18} /> },
  { id: 'sound', icon: <IconSound size={18} /> },
  { id: 'writing', icon: <IconPen size={18} /> },
];

export function SettingsSheet({ settings, lang, t, onChange, onLangChange, onClose }: SettingsSheetProps) {
  const [tab, setTab] = useState<Tab>('page');
  const sheetRef = useRef<HTMLElement>(null);
  const currentPaper = PAPERS[settings.paper];

  useEffect(() => {
    sheetRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onPointer = (event: PointerEvent) => {
      const target = event.target as HTMLElement;
      if (sheetRef.current?.contains(target)) return;
      if (target.closest('[data-open-settings]')) return;
      if (target.closest('[data-keep-panel]')) return;
      onClose();
    };
    window.addEventListener('pointerdown', onPointer);
    return () => window.removeEventListener('pointerdown', onPointer);
  }, [onClose]);

  const sizeIndex = SIZE_STEPS.indexOf(settings.size);

  return (
    <aside
      ref={sheetRef}
      className="sheet-panel"
      aria-label={t.settings.title}
      tabIndex={-1}
      data-keep-panel="true"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="sheet-head">
        <h2 className="sheet-title">{t.settings.title}</h2>
        <CloseButton label={t.settings.close} onClick={onClose} />
      </div>

      <nav className="sheet-tabs" aria-label={t.settings.title}>
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className="sheet-tab"
            aria-current={tab === item.id ? 'page' : undefined}
            onClick={() => setTab(item.id)}
          >
            {item.icon}
            {t.settings.tabs[item.id]}
          </button>
        ))}
      </nav>

      <div className="sheet-content">
        {tab === 'page' && (
          <div className="set-card">
            <Block label={t.settings.paper}>
              <div className="circles" role="radiogroup" aria-label={t.settings.paper}>
                {PAPER_IDS.map((id) => {
                  const p = PAPERS[id];
                  const selected = settings.paper === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className="circle"
                      onClick={() => onChange({ paper: id })}
                    >
                      <span
                        className="disc"
                        style={{
                          backgroundColor: roomColor(p),
                          color: inkColor(p, 'black'),
                        }}
                      >
                        Aa
                      </span>
                      <span className="caption">{t.papers[id]}</span>
                    </button>
                  );
                })}
              </div>
            </Block>

            <Block label={t.settings.sheet}>
              <div className="tiles tiles-wide" role="radiogroup" aria-label={t.settings.sheet}>
                {[
                  { curved: false, name: t.settings.flat, caption: t.settings.flatCaption },
                  { curved: true, name: t.settings.curved, caption: t.settings.curvedCaption },
                ].map((item) => (
                  <button
                    key={String(item.curved)}
                    type="button"
                    role="radio"
                    aria-checked={settings.curved === item.curved}
                    className="tile tile-wide"
                    onClick={() => onChange({ curved: item.curved })}
                  >
                    <span className="sheet-icon" data-curved={item.curved ? 'true' : 'false'} aria-hidden="true" />
                    <span className="tile-text">
                      <span className="tile-name">{item.name}</span>
                      <span className="caption">{item.caption}</span>
                    </span>
                  </button>
                ))}
              </div>
            </Block>

            <Block label={t.settings.ink}>
              <div className="circles" role="radiogroup" aria-label={t.settings.ink}>
                {INK_IDS.map((id) => {
                  const selected = settings.ink === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className="circle"
                      onClick={() => onChange({ ink: id })}
                    >
                      <span
                        className="disc disc-ink"
                        style={{ backgroundColor: roomColor(currentPaper), color: inkColor(currentPaper, id) }}
                      >
                        Aa
                      </span>
                      <span className="caption">{t.inks[id]}</span>
                    </button>
                  );
                })}
              </div>
            </Block>

            <Block label={t.settings.ornament}>
              <div className="circles circles-small" role="radiogroup" aria-label={t.settings.ornament}>
                {ORNAMENT_IDS.map((id) => {
                  const selected = settings.ornament === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className="circle circle-small"
                      aria-label={t.ornaments[id]}
                      onClick={() => onChange({ ornament: id })}
                    >
                      <span
                        className="disc disc-ornament"
                        style={{ backgroundColor: roomColor(currentPaper), color: inkColor(currentPaper, 'black') }}
                      >
                        {id === 'none' ? <span className="ornament-none" /> : <Ornament id={id} ink={inkColor(currentPaper, 'black')} />}
                      </span>
                      <span className="caption">{t.ornaments[id]}</span>
                    </button>
                  );
                })}
              </div>
            </Block>

            <Block label={t.settings.fonts}>
              <div className="tiles" role="radiogroup" aria-label={t.settings.fonts}>
                {FONT_IDS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={settings.font === id}
                    className="tile"
                    onClick={() => onChange({ font: id })}
                  >
                    <span className="sample" style={{ fontFamily: FONTS[id].stack }}>
                      Aa
                    </span>
                    <span className="caption">{FONTS[id].name}</span>
                  </button>
                ))}
              </div>
            </Block>

            <Block label={t.settings.textSize}>
              <span className="stepper">
                <button
                  type="button"
                  aria-label={t.settings.smaller}
                  disabled={sizeIndex <= 0}
                  onClick={() => onChange({ size: SIZE_STEPS[Math.max(0, sizeIndex - 1)] })}
                >
                  <IconMinus size={14} />
                </button>
                <output aria-live="polite" style={{ fontFamily: FONTS[settings.font].stack }}>
                  {settings.size}
                </output>
                <button
                  type="button"
                  aria-label={t.settings.larger}
                  disabled={sizeIndex >= SIZE_STEPS.length - 1}
                  onClick={() => onChange({ size: SIZE_STEPS[Math.min(SIZE_STEPS.length - 1, sizeIndex + 1)] })}
                >
                  <IconPlus size={14} />
                </button>
              </span>
            </Block>
          </div>
        )}

        {tab === 'lamp' && (
          <div className="set-card">
            <Row label={t.settings.warmth} hint={t.settings.warmthHint}>
              <Slider label={t.settings.warmth} value={settings.warmth} max={LIMITS.warmthMax} onChange={(warmth) => onChange({ warmth })} />
            </Row>
            <Row label={t.settings.brightness} hint={t.settings.brightnessHint}>
              <Slider
                label={t.settings.brightness}
                value={settings.intensity}
                max={LIMITS.intensityMax}
                onChange={(intensity) => onChange({ intensity })}
              />
            </Row>
            <Row label={t.settings.halo} hint={t.settings.haloHint}>
              <Slider label={t.settings.halo} value={settings.halo} max={LIMITS.haloMax} onChange={(halo) => onChange({ halo })} />
            </Row>
          </div>
        )}

        {tab === 'sound' && (
          <div className="set-card">
            <Block label={t.settings.ambience}>
              <div className="circles" role="radiogroup" aria-label={t.settings.ambience}>
                {AMBIENCE_IDS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={settings.ambience === id}
                    className="circle"
                    onClick={() => onChange({ ambience: id })}
                  >
                    <span className="disc disc-icon">{ambienceIcon(id)}</span>
                    <span className="caption">{t.ambiences[id]}</span>
                  </button>
                ))}
              </div>
            </Block>
            <Row label={t.settings.sound} hint={t.settings.soundHint}>
              <Switch label={t.settings.sound} checked={settings.sound} onChange={(sound) => onChange({ sound })} />
            </Row>
            <Row label={t.settings.volume}>
              <Slider label={t.settings.volume} value={settings.volume} max={100} onChange={(volume) => onChange({ volume })} />
            </Row>
            <Row label={t.settings.keySounds}>
              <Switch label={t.settings.keySounds} checked={settings.keySounds} onChange={(keySounds) => onChange({ keySounds })} />
            </Row>
            <Row label={t.settings.bell} hint={t.settings.bellHint}>
              <Switch label={t.settings.bell} checked={settings.bell} onChange={(bell) => onChange({ bell })} />
            </Row>
            <Row label={t.settings.carriage}>
              <Switch
                label={t.settings.carriage}
                checked={settings.carriageReturn}
                onChange={(carriageReturn) => onChange({ carriageReturn })}
              />
            </Row>
          </div>
        )}

        {tab === 'writing' && (
          <div className="set-card">
            <Row label={t.settings.forward} hint={t.settings.forwardHint}>
              <Switch label={t.settings.forward} checked={settings.noBackspace} onChange={(noBackspace) => onChange({ noBackspace })} />
            </Row>
            <Row label={t.settings.spellcheck} hint={t.settings.spellcheckHint}>
              <Switch label={t.settings.spellcheck} checked={settings.spellcheck} onChange={(spellcheck) => onChange({ spellcheck })} />
            </Row>
          </div>
        )}

        <div className="set-language">
          <span className="set-language-label">{t.settings.language}</span>
          <div className="segmented" role="radiogroup" aria-label={t.settings.language}>
            {(['tr', 'en'] as Lang[]).map((code) => (
              <button
                key={code}
                type="button"
                role="radio"
                aria-checked={lang === code}
                className="segment"
                onClick={() => onLangChange(code)}
              >
                {t.settings.languages[code]}
              </button>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
}
