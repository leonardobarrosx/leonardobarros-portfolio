import { useEffect, useRef, useState } from "react";
import { LANGS } from "../data/content";
import type { ThemeId } from "../data/themes";
import { usePrefs } from "../state/prefs";
import { Swatches } from "./ThemeMenu";

/**
 * One "Settings" pill for the desktop nav: language, colour theme, light/dark and motion live in a
 * single panel instead of four separate controls. The pill still shows the current language, accent
 * and scheme at a glance.
 */
export function SettingsMenu() {
  const { lang, setLang, theme, t, motionOn, toggleMotion, scheme, toggleScheme } = usePrefs();
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState<ThemeId | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("pointerdown", onDoc);
    window.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDoc); window.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <div className="pill seg settings" ref={root}>
      <button ref={button} onClick={() => setOpen((o) => !o)} aria-haspopup="dialog" aria-expanded={open} aria-label={t.nav.settings} title={t.nav.settings}>
        <span aria-hidden="true">{lang.toUpperCase()}</span>
        <i className="thememenu__dot" aria-hidden="true" />
        <span aria-hidden="true">{scheme === "dark" ? "☾" : "☀"}</span>
        <i className="settings__caret" aria-hidden="true">▾</i>
      </button>
      {open && (
        <div className="settings__pop" role="dialog" aria-label={t.nav.settings}>
          <div className="settings__row">
            <span className="mono settings__key">{t.nav.language}</span>
            <div className="settings__langs" role="group" aria-label={t.nav.language}>
              {LANGS.map((l) => (
                <button key={l.code} className={l.code === lang ? "is-active" : ""} onClick={() => setLang(l.code)} aria-pressed={l.code === lang} lang={l.html} title={l.name}>
                  {l.code.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          <div className="settings__row">
            <span className="mono settings__key">{t.nav.theme} · {t.themes[hover ?? theme]}</span>
            <Swatches onHover={setHover} />
          </div>
          <div className="settings__row settings__row--pair">
            <span className="mono settings__key">{t.nav.appearance}</span>
            <div className="settings__toggle" role="group" aria-label={t.nav.appearance}>
              <button className={scheme === "light" ? "is-active" : ""} aria-pressed={scheme === "light"} onClick={() => scheme !== "light" && toggleScheme()} aria-label={`${t.nav.appearance} ☀`}>☀</button>
              <button className={scheme === "dark" ? "is-active" : ""} aria-pressed={scheme === "dark"} onClick={() => scheme !== "dark" && toggleScheme()} aria-label={`${t.nav.appearance} ☾`}>☾</button>
            </div>
          </div>
          <div className="settings__row settings__row--pair">
            <span className="mono settings__key">{t.nav.motion}</span>
            <div className="settings__toggle" role="group" aria-label={t.nav.motion}>
              <button className={motionOn ? "is-active" : ""} aria-pressed={motionOn} onClick={() => !motionOn && toggleMotion()}>{t.nav.on}</button>
              <button className={!motionOn ? "is-active" : ""} aria-pressed={!motionOn} onClick={() => motionOn && toggleMotion()}>{t.nav.off}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
