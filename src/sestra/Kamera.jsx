// Kamera přímo ve stránce (jako v PillGaze): vyfotí sama, když je obraz ostrý a telefon se nehýbe.
// Po vyfocení čeká, až se obraz pohne (další list), teprve pak fotí znovu.
//   onFoto(file)  každá vyfocená fotka (JPEG)
//   onChyba()     kameru nejde zapnout (zakázaná, chybí HTTPS, počítač bez kamery)
import { useEffect, useRef, useState } from 'react';

const KONTROLA_MS = 150; // jak často se kontroluje obraz
const OSTROST_MIN = 120;
const POHYB_MAX = 6; // největší pohyb mezi snímky, kdy se ještě fotí
const KLID_KONTROL = 4; // kolikrát po sobě musí být obraz v pořádku
const POHYB_DALSI = 20; // po vyfocení: takový pohyb = míří se na další list
const W = 160; // zmenšený snímek pro výpočty
const H = 120;

function jasy(ctx) {
  const { data } = ctx.getImageData(0, 0, W, H);
  const g = new Float32Array(W * H);
  for (let i = 0; i < g.length; i++) g[i] = data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114;
  return g;
}

// Rozptyl rozdílů jasu proti 4 sousedům: ostré hrany = velké rozdíly.
function ostrost(g) {
  let s = 0;
  let s2 = 0;
  let n = 0;
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      const e = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - W] - g[i + W];
      s += e;
      s2 += e * e;
      n++;
    }
  }
  const m = s / n;
  return s2 / n - m * m;
}

function pohyb(g, pred) {
  if (!pred) return Infinity;
  let d = 0;
  for (let i = 0; i < g.length; i++) d += Math.abs(g[i] - pred[i]);
  return d / g.length;
}

// Telefony s víc objektivy dají na 'environment' často ultraširokoúhlý (iPhone Pro hlavně zblízka).
// Hlavní objektiv se pozná podle názvu, který je vidět až po povolení kamery.
// iOS: „Back Camera“ / „Zadní fotoaparát“; Android: „camera2 0, facing back“ (hlavní má nejnižší číslo).
const ZADNI = /back|rear|zadní|zadni/i;
const VEDLEJSI = /ultra|wide|širok|sirok|tele|dual|duál|dualni|triple|troj|macro|makro|depth/i;
const ROZLISENI = { width: { ideal: 2560 }, height: { ideal: 1920 } }; // ruční písmo potřebuje rozlišení

async function hlavniZadni() {
  const cislo = (d) => Number(d.label.match(/camera2? (\d+)/i)?.[1] ?? 99);
  return (await navigator.mediaDevices.enumerateDevices())
    .filter((d) => d.kind === 'videoinput' && ZADNI.test(d.label) && !VEDLEJSI.test(d.label))
    .sort((a, b) => cislo(a) - cislo(b))[0]?.deviceId;
}

async function otevritKameru() {
  const gum = (video) => navigator.mediaDevices.getUserMedia({ video, audio: false });
  const vychozi = { facingMode: 'environment', ...ROZLISENI };
  const s = await gum(vychozi);
  let hlavni;
  try {
    hlavni = await hlavniZadni();
  } catch {
    return s;
  }
  if (!hlavni || hlavni === s.getVideoTracks()[0]?.getSettings().deviceId) return s;
  // Dvě kamery naráz telefon většinou neotevře, takže nejdřív zavřít.
  s.getTracks().forEach((t) => t.stop());
  try {
    return await gum({ deviceId: { exact: hlavni }, ...ROZLISENI });
  } catch {
    return gum(vychozi);
  }
}

export function Kamera({ onFoto, onChyba, children }) {
  const video = useRef(null);
  const nabito = useRef(true); // smí se teď fotit automaticky?
  const vyfotitRef = useRef(null);
  const [klid, setKlid] = useState(false);
  const [mam, setMam] = useState(false);
  const [bezi, setBezi] = useState(false);
  const [ceka, setCeka] = useState(false); // vyfoceno, čeká se na další list

  function vyfotit() {
    const v = video.current;
    if (!v?.videoWidth) return;
    nabito.current = false;
    setCeka(true);
    setKlid(false);
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0);
    c.toBlob(
      (blob) => {
        if (!blob) return;
        onFoto(new File([blob], `list-${Date.now()}.jpg`, { type: 'image/jpeg' }));
        navigator.vibrate?.(80);
        setMam(true);
        setTimeout(() => setMam(false), 1500);
      },
      'image/jpeg',
      0.92,
    );
  }
  vyfotitRef.current = vyfotit;

  useEffect(() => {
    let stream;
    let timer;
    let konec = false;
    let pred = null;
    let vKlidu = 0;
    const maly = document.createElement('canvas');
    maly.width = W;
    maly.height = H;
    const ctx = maly.getContext('2d', { willReadFrequently: true });

    function kontrola() {
      const v = video.current;
      if (!v || v.readyState < 2) return;
      ctx.drawImage(v, 0, 0, W, H);
      const g = jasy(ctx);
      const p = pohyb(g, pred);
      pred = g;
      if (!nabito.current) {
        if (p > POHYB_DALSI) {
          nabito.current = true;
          setCeka(false);
        }
        return;
      }
      const ok = p < POHYB_MAX && ostrost(g) > OSTROST_MIN;
      vKlidu = ok ? vKlidu + 1 : 0;
      setKlid(ok);
      if (vKlidu >= KLID_KONTROL) {
        vKlidu = 0;
        vyfotitRef.current();
      }
    }

    (async () => {
      try {
        stream = await otevritKameru();
      } catch {
        if (!konec) onChyba();
        return;
      }
      if (konec) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      video.current.srcObject = stream;
      await video.current.play().catch(() => {});
      setBezi(true);
      timer = setInterval(kontrola, KONTROLA_MS);
    })();

    // Při zavření kameru vypnout, jinak svítí kontrolka dál.
    return () => {
      konec = true;
      clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="s-kamera">
      {/* playsInline = na iPhonu se video nepřepne do celé obrazovky */}
      <video ref={video} className="s-kamera-video" playsInline muted autoPlay />
      <div className="s-kamera-dole">
        <p className={mam ? 's-kamera-hint ok' : 's-kamera-hint'} role="status">
          {!bezi
            ? 'Zapínám kameru…'
            : mam
              ? 'Mám to ✓'
              : ceka
                ? 'Vyfoceno – namiřte na další list'
                : klid
                  ? 'Držte…'
                  : 'Namiřte na list a držte telefon v klidu'}
        </p>
        <div className="s-kamera-akce">
          <button type="button" className="s-btn s-btn-primary" onClick={vyfotit} disabled={!bezi}>
            Vyfotit teď
          </button>
          {children}
        </div>
      </div>
    </div>
  );
}
