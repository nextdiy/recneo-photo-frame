#!/usr/bin/env node
/**
 * Recneo Static Layout & Sitemap Compiler (Zero-Dependency)
 *
 * Single source of truth for shared <header> (desktop dropdowns + mobile drawer),
 * <footer> (tool matrix + per-page EN/JA/KO language switcher), and sitemap.xml.
 *
 * Usage:
 *   node scripts/sync-layout.mjs          # Sync all HTML pages & regenerate sitemap.xml
 *   node scripts/sync-layout.mjs --check  # Verify all files are in sync (CI / pre-push)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CHECK_ONLY = process.argv.includes('--check');
const SITE_ORIGIN = 'https://recneo.com';
const LASTMOD = '2027-01-02';
const LOCALE_ORDER = ['en', 'ja', 'ko', 'id', 'pt'];

const PAGES = [
  { slug: 'index',               route: '/',                    priority: '1.0', group: 'home' },
  { slug: 'photo-frame',         route: '/photo-frame',         priority: '0.9', group: 'frame' },
  { slug: 'white-border',        route: '/white-border',        priority: '0.9', group: 'frame' },
  { slug: 'exif-frame',          route: '/exif-frame',          priority: '0.9', group: 'frame' },
  { slug: 'film-frame',          route: '/film-frame',          priority: '0.9', group: 'frame' },
  { slug: 'combine-photos',      route: '/combine-photos',      priority: '0.9', group: 'combine' },
  { slug: 'split-image',         route: '/split-image',         priority: '0.9', group: 'split' },
  { slug: 'remove-exif',         route: '/remove-exif',         priority: '0.9', group: 'privacy' },
  { slug: 'remove-gps',          route: '/remove-gps',          priority: '0.9', group: 'privacy' },
  { slug: 'ai-metadata-remover', route: '/ai-metadata-remover', priority: '0.9', group: 'privacy' },
  { slug: 'exif-editor',         route: '/exif-editor',         priority: '0.9', group: 'privacy' },
  { slug: 'change-image-dpi',    route: '/change-image-dpi',    priority: '0.9', group: 'privacy' },
  { slug: 'redact-image',        route: '/redact-image',        priority: '0.9', group: 'privacy' },
];

const LOCALES = {
  en: {
    prefix: '',
    homeHref: '/',
    homeLabel: 'Home',
    menuAria: 'Menu',
    primaryAria: 'Primary',
    tagline: 'Make every frame yours. Privacy-first local browser photography tools.',
    localBadge: '100% Client-Side · Zero Upload',
    friendTitle: 'BoxFrame — CD & Album Display Frames',
    nav: {
      frameGroup: 'Photo Frame',
      combine: 'Combine Photos',
      split: 'Split Image',
      privacyGroup: 'EXIF & Privacy',
    },
    footerCols: {
      studio: 'Photo Studio',
      privacy: 'EXIF & Privacy',
    },
    frameItems: [
      { slug: 'photo-frame',  title: 'All Photo Frames',           short: 'Photo Frame',       desc: 'Minimal white, gallery mat, EXIF, film & frosted glass' },
      { slug: 'white-border', title: 'White Border for Instagram', short: 'White Border',      desc: 'Pad photos to 3:4, 4:5, or 1:1 with zero cropping' },
      { slug: 'exif-frame',   title: 'Camera EXIF Frame',          short: 'Camera EXIF Frame', desc: 'Print camera model, focal length, aperture & ISO' },
      { slug: 'film-frame',   title: '35mm Film Border',           short: '35mm Film Border',  desc: 'Classic analog sprocket margins & frame numbering' },
    ],
    privacyItems: [
      { slug: 'remove-exif',         title: 'Remove EXIF',                 short: 'Remove EXIF',         desc: 'Batch strip GPS, camera & device metadata losslessly' },
      { slug: 'remove-gps',          title: 'Remove Location & GPS',       short: 'Remove GPS',          desc: 'Clear GPS coordinates while keeping camera EXIF' },
      { slug: 'ai-metadata-remover', title: 'AI Metadata & C2PA Remover',  short: 'AI Metadata Remover', desc: 'Strip C2PA, Instagram AI labels, PNG prompts & NAI stealth' },
      { slug: 'exif-editor',         title: 'EXIF Editor & Viewer',        short: 'EXIF Editor',         desc: 'Inspect and edit camera, lens, date & GPS tags locally' },
      { slug: 'change-image-dpi',    title: 'Image DPI Converter & Checker', short: 'Change Image DPI',  desc: 'Check DPI & losslessly change JPEG/PNG to 200 or 300 DPI' },
      { slug: 'redact-image',        title: 'Redact & Censor Image',       short: 'Redact Image',        desc: 'Black out text, blur license plates, faces & sensitive info' },
    ],
    mobileExtra: [
      { slug: 'combine-photos', short: 'Combine Photos' },
      { slug: 'split-image',    short: 'Split Image' },
    ],
  },
  ja: {
    prefix: '/ja',
    homeHref: '/ja/',
    homeLabel: 'ホーム',
    menuAria: 'メニュー',
    primaryAria: 'メインナビゲーション',
    tagline: 'すべてのフレームを、あなたの表現に。サーバー送信なしのブラウザ写真ツール。',
    localBadge: '100% ブラウザ内処理 · サーバー送信なし',
    friendTitle: 'BoxFrame — CD・アルバム用木製ディスプレイフレーム',
    nav: {
      frameGroup: 'フォトフレーム',
      combine: '画像結合',
      split: '画像分割',
      privacyGroup: 'EXIF・プライバシー',
    },
    footerCols: {
      studio: 'フォトフレーム・編集',
      privacy: 'EXIF・プライバシー',
    },
    frameItems: [
      { slug: 'photo-frame',  title: 'すべてのフォトフレーム',   short: 'フォトフレーム',  desc: '白枠・ギャラリーマット・EXIF・フィルム・すりガラス' },
      { slug: 'white-border', title: '白枠・インスタ余白追加',   short: '白枠追加',        desc: '3:4・4:5・1:1へ切り抜きなしで美しい白枠を追加' },
      { slug: 'exif-frame',   title: 'カメラEXIFフレーム',       short: 'EXIFフレーム',    desc: '機種名・焦点距離・F値・シャッター速度・ISOを自動印字' },
      { slug: 'film-frame',   title: '35mmフィルム枠',           short: '35mmフィルム枠',  desc: 'パーフォレーションとコマ番号付きのアナログフィルム風' },
    ],
    privacyItems: [
      { slug: 'remove-exif',         title: 'EXIF削除（一括無劣化）',     short: 'EXIF削除',              desc: 'GPS位置情報・カメラ情報・撮影日時をまとめて削除' },
      { slug: 'remove-gps',          title: '位置情報・GPSのみ削除',      short: '位置情報・GPS削除',     desc: 'カメラ設定を残したままGPS座標だけを安全に消去' },
      { slug: 'ai-metadata-remover', title: 'AIメタデータ・C2PA確認＆削除', short: 'AIメタデータ・C2PA削除', desc: 'C2PA・IPTC AIタグ・PNGプロンプト・NAIステルスを確認＆削除' },
      { slug: 'exif-editor',         title: 'EXIF確認・編集',             short: 'EXIF確認・編集',        desc: 'カメラ・レンズ・撮影日時・GPS情報をブラウザで閲覧・編集' },
      { slug: 'change-image-dpi',    title: '画像DPI変換・解像度変更',     short: 'DPI変換・確認',         desc: 'JPEG・PNGのDPI確認と300・350・600dpi無劣化変換' },
      { slug: 'redact-image',        title: '画像モザイク・黒塗り',       short: 'モザイク・黒塗り',      desc: 'スクショや写真の個人情報・顔・文字をローカルで隠す' },
    ],
    mobileExtra: [
      { slug: 'combine-photos', short: '画像結合' },
      { slug: 'split-image',    short: '画像分割' },
    ],
  },
  ko: {
    prefix: '/ko',
    homeHref: '/ko/',
    homeLabel: '홈',
    menuAria: '메뉴',
    primaryAria: '주요 메뉴',
    tagline: '모든 프레임을 나만의 시선으로. 서버 업로드 없는 무료 브라우저 사진 도구.',
    localBadge: '100% 브라우저 로컬 처리 · 서버 업로드 없음',
    friendTitle: 'BoxFrame — CD·앨범 원목 디스플레이 액자',
    nav: {
      frameGroup: '포토 프레임',
      combine: '사진 합치기',
      split: '사진 분할',
      privacyGroup: 'EXIF·개인정보',
    },
    footerCols: {
      studio: '포토 스튜디오',
      privacy: 'EXIF·개인정보',
    },
    frameItems: [
      { slug: 'photo-frame',  title: '모든 포토 프레임',           short: '포토 프레임',     desc: '미니멀 화이트·갤러리 매트·EXIF·필름·유리 블러' },
      { slug: 'white-border', title: '사진 흰 테두리 · 인스타 여백', short: '인스타 흰 테두리', desc: '3:4·4:5·1:1 피드 비율에 자르기 없이 여백 추가' },
      { slug: 'exif-frame',   title: '카메라 EXIF 프레임',         short: 'EXIF 프레임',     desc: '카메라 모델·초점거리·조리개·셔터스피드·ISO 자동 표시' },
      { slug: 'film-frame',   title: '35mm 필름 테두리',           short: '35mm 필름 프레임', desc: '아날로그 필름 스프로킷과 프레임 번호 디자인' },
    ],
    privacyItems: [
      { slug: 'remove-exif',         title: 'EXIF 제거 (일괄 무손실)',     short: 'EXIF 제거',          desc: 'GPS 위치·카메라·기기 메타데이터를 원본 화질 그대로 삭제' },
      { slug: 'remove-gps',          title: '위치정보·GPS만 삭제',        short: '위치정보·GPS 삭제',  desc: '카메라 촬영 설정은 유지하고 GPS 좌표만 안전하게 제거' },
      { slug: 'ai-metadata-remover', title: 'AI 메타데이터·NAI·C2PA 삭제', short: 'AI 메타데이터·C2PA', desc: 'C2PA·IPTC AI 태그·PNG 프롬프트·NAI 스텔스 확인 및 삭제' },
      { slug: 'exif-editor',         title: 'EXIF 확인·편집기',           short: 'EXIF 확인·편집',     desc: '카메라·렌즈·촬영 날짜·GPS 태그를 로컬에서 확인 및 수정' },
      { slug: 'change-image-dpi',    title: '이미지 DPI 변경·확인',        short: '이미지 DPI 변경',    desc: 'JPEG·PNG 화질 저하 없이 200·300·600 DPI 무손실 변환' },
      { slug: 'redact-image',        title: '사진 모자이크·가리기',       short: '사진 모자이크',      desc: '스크린샷과 사진의 민감한 정보를 안전하게 블러·검은색 가리기' },
    ],
    mobileExtra: [
      { slug: 'combine-photos', short: '사진 합치기' },
      { slug: 'split-image',    short: '사진 분할' },
    ],
  },
  id: {
    prefix: '/id',
    onlyPages: ['split-image'],
    homeHref: '/',
    homeLabel: 'Beranda',
    menuAria: 'Menu',
    primaryAria: 'Navigasi Utama',
    tagline: 'Buat setiap frame jadi milikmu. Alat foto lokal di browser tanpa unggah ke server.',
    localBadge: '100% Lokal di Browser · Tanpa Unggah',
    friendTitle: 'BoxFrame — Bingkai Kayu Pajangan CD & Album',
    nav: {
      frameGroup: 'Bingkai Foto',
      combine: 'Gabung Foto',
      split: 'Potong Grid',
      privacyGroup: 'EXIF & Privasi',
    },
    footerCols: {
      studio: 'Studio Foto',
      privacy: 'EXIF & Privasi',
    },
    frameItems: [
      { slug: 'photo-frame',  title: 'Semua Bingkai Foto',           short: 'Bingkai Foto',      desc: 'Bingkai putih, galeri mat, EXIF, film 35mm & kaca buram' },
      { slug: 'white-border', title: 'Bingkai Putih Instagram',      short: 'Bingkai Putih IG',  desc: 'Tambah margin 3:4, 4:5, atau 1:1 tanpa memotong foto' },
      { slug: 'exif-frame',   title: 'Bingkai EXIF Kamera',          short: 'Bingkai EXIF',      desc: 'Tampilkan model kamera, focal length, bukaan & ISO' },
      { slug: 'film-frame',   title: 'Bingkai Film 35mm',            short: 'Bingkai Film 35mm', desc: 'Tepi klise analog klasik dengan nomor frame' },
    ],
    privacyItems: [
      { slug: 'remove-exif',         title: 'Hapus EXIF (Batch)',           short: 'Hapus EXIF',           desc: 'Hapus GPS, info kamera & metadata tanpa turun kualitas' },
      { slug: 'remove-gps',          title: 'Hapus Lokasi & GPS',           short: 'Hapus GPS',            desc: 'Bersihkan koordinat GPS sambil menjaga EXIF kamera' },
      { slug: 'ai-metadata-remover', title: 'Hapus Metadata AI & C2PA',     short: 'Hapus Metadata AI',    desc: 'Bersihkan C2PA, label AI Instagram, prompt PNG & NAI' },
      { slug: 'exif-editor',         title: 'Viewer & Editor EXIF',         short: 'Editor EXIF',          desc: 'Cek dan edit tag kamera, lensa, tanggal & GPS lokal' },
      { slug: 'change-image-dpi',    title: 'Ubah & Cek DPI Gambar',        short: 'Ubah DPI Gambar',      desc: 'Cek DPI & ubah JPEG/PNG ke 200 atau 300 DPI tanpa kompresi' },
      { slug: 'redact-image',        title: 'Sensor & Blur Gambar',         short: 'Sensor Gambar',        desc: 'Tutup teks sensitif, wajah & plat nomor di screenshot' },
    ],
    mobileExtra: [
      { slug: 'combine-photos', short: 'Gabung Foto' },
      { slug: 'split-image',    short: 'Potong Grid' },
    ],
  },
  pt: {
    prefix: '/pt',
    onlyPages: ['split-image'],
    homeHref: '/',
    homeLabel: 'Início',
    menuAria: 'Menu',
    primaryAria: 'Navegação Principal',
    tagline: 'Deixe cada foto com a sua cara. Ferramentas de fotografia 100% locais no navegador.',
    localBadge: '100% Local no Navegador · Sem Upload',
    friendTitle: 'BoxFrame — Molduras de Madeira para CDs e Álbuns',
    nav: {
      frameGroup: 'Molduras',
      combine: 'Juntar Fotos',
      split: 'Dividir Imagem',
      privacyGroup: 'EXIF e Privacidade',
    },
    footerCols: {
      studio: 'Estúdio de Fotos',
      privacy: 'EXIF e Privacidade',
    },
    frameItems: [
      { slug: 'photo-frame',  title: 'Todas as Molduras',             short: 'Moldura para Foto', desc: 'Borda branca, galeria, EXIF, filme 35mm e vidro fosco' },
      { slug: 'white-border', title: 'Borda Branca para Instagram',   short: 'Borda Branca IG',   desc: 'Ajuste para 3:4, 4:5 ou 1:1 sem cortar a foto' },
      { slug: 'exif-frame',   title: 'Moldura com EXIF da Câmera',    short: 'Moldura EXIF',      desc: 'Imprima câmera, distância focal, abertura e ISO' },
      { slug: 'film-frame',   title: 'Moldura de Filme 35mm',         short: 'Moldura Filme 35mm', desc: 'Borda analógica clássica com numeração de quadro' },
    ],
    privacyItems: [
      { slug: 'remove-exif',         title: 'Remover EXIF (Em Lote)',       short: 'Remover EXIF',        desc: 'Apague GPS, câmera e metadados sem perder qualidade' },
      { slug: 'remove-gps',          title: 'Remover Localização e GPS',    short: 'Remover GPS',         desc: 'Limpe coordenadas GPS mantendo os dados da câmera' },
      { slug: 'ai-metadata-remover', title: 'Remover Metadados IA e C2PA',  short: 'Remover Metadados IA', desc: 'Limpe C2PA, selo IA do Instagram, prompts PNG e NAI' },
      { slug: 'exif-editor',         title: 'Visualizar e Editar EXIF',     short: 'Editor EXIF',         desc: 'Veja e edite tags de câmera, lente, data e GPS' },
      { slug: 'change-image-dpi',    title: 'Alterar e Verificar DPI',      short: 'Alterar DPI',         desc: 'Verifique e mude JPEG/PNG para 200 ou 300 DPI sem perda' },
      { slug: 'redact-image',        title: 'Censurar e Borrar Imagem',     short: 'Censurar Imagem',     desc: 'Oculte textos sensíveis, rostos e placas em prints' },
    ],
    mobileExtra: [
      { slug: 'combine-photos', short: 'Juntar Fotos' },
      { slug: 'split-image',    short: 'Dividir Imagem' },
    ],
  },
};

function localeHasPage(locale, slug) {
  const only = LOCALES[locale].onlyPages;
  return !only || only.includes(slug);
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function pageUrl(locale, slug) {
  const targetLocale = localeHasPage(locale, slug) ? locale : 'en';
  const prefix = LOCALES[targetLocale].prefix;
  if (slug === 'index') return prefix ? `${prefix}/` : '/';
  return `${prefix}/${slug}`;
}

function renderLangLinks(currentLocale, slug, separator = false) {
  const langs = [
    { code: 'en', label: 'EN' },
    { code: 'ja', label: '日本語' },
    { code: 'ko', label: '한국어' },
    { code: 'id', label: 'Indonesia' },
    { code: 'pt', label: 'Português' },
  ].filter(({ code }) => localeHasPage(code, slug));
  return langs.map(({ code, label }) => {
    if (code === currentLocale) return `<span class="text-ink">${label}</span>`;
    return `<a href="${pageUrl(code, slug)}" hreflang="${code}" class="hover:text-ink transition-colors">${label}</a>`;
  }).join(separator ? '\n          ' : '\n          ');
}

function renderHeader(locale, page) {
  const cfg = LOCALES[locale];
  const isFrameGroup = page.group === 'frame';
  const isPrivacyGroup = page.group === 'privacy';
  const isCombine = page.slug === 'combine-photos';
  const isSplit = page.slug === 'split-image';

  const triggerClass = (active) => active
    ? 'inline-flex items-center gap-1 text-ink font-medium py-1 border-b border-ink transition-colors whitespace-nowrap'
    : 'inline-flex items-center gap-1 hover:text-ink py-1 transition-colors whitespace-nowrap';

  const linkClass = (active) => active
    ? 'text-ink font-medium py-1 border-b border-ink transition-colors whitespace-nowrap'
    : 'hover:text-ink py-1 transition-colors whitespace-nowrap';

  const ddItemHtml = (item) => {
    const active = item.slug === page.slug;
    const bg = active ? 'bg-white' : 'hover:bg-white';
    return `              <a href="${pageUrl(locale, item.slug)}" class="block px-4 py-2.5 ${bg} transition-colors">
                <div class="text-[13px] font-medium text-ink">${esc(item.title)}</div>
                <div class="text-[12px] font-light text-[#595753] leading-snug mt-0.5">${esc(item.desc)}</div>
              </a>`;
  };

  const mobileLink = (slug, label) => {
    const active = slug === page.slug;
    const cls = active ? 'py-1.5 text-left text-ink font-normal' : 'py-1.5 text-left text-muted hover:text-ink';
    return `          <a href="${pageUrl(locale, slug)}" class="${cls}">${esc(label)}</a>`;
  };

  return `<!-- RECNEO:HEADER -->
  <style>.nav-dropdown.is-open{opacity:1!important;pointer-events:auto!important;transform:translateY(0)!important;}</style>
  <header class="sticky top-0 z-50 bg-white/90 backdrop-blur-md border-b border-hairline/80">
    <div class="max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14 h-[68px] flex items-center justify-between">
      <a href="${cfg.homeHref}" class="text-[14px] font-medium tracking-[0.26em] uppercase text-ink hover:opacity-65 transition-opacity">
        RECNEO
      </a>

      <nav class="hidden md:flex items-center gap-6 lg:gap-8 text-[13px] text-[#595753]" aria-label="${esc(cfg.primaryAria)}">
        <div class="relative group nav-dd-wrap">
          <button type="button" onclick="window.__recneoToggleNav(this)" class="${triggerClass(isFrameGroup)}" aria-haspopup="true">
            <span>${esc(cfg.nav.frameGroup)}</span>
            <svg class="w-3.5 h-3.5 transition-transform duration-150 group-hover:rotate-180" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
          </button>
          <div class="nav-dropdown opacity-0 pointer-events-none translate-y-1 group-hover:opacity-100 group-hover:pointer-events-auto group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:pointer-events-auto group-focus-within:translate-y-0 transition-all duration-150 absolute left-0 top-full pt-3 z-50 w-[300px]">
            <div class="bg-[#FAF9F6] border border-hairline shadow-[0_18px_44px_rgba(0,0,0,0.08)] py-2">
${cfg.frameItems.map(ddItemHtml).join('\n')}
            </div>
          </div>
        </div>

        <a href="${pageUrl(locale, 'combine-photos')}" class="${linkClass(isCombine)}">${esc(cfg.nav.combine)}</a>
        <a href="${pageUrl(locale, 'split-image')}" class="${linkClass(isSplit)}">${esc(cfg.nav.split)}</a>

        <div class="relative group nav-dd-wrap">
          <button type="button" onclick="window.__recneoToggleNav(this)" class="${triggerClass(isPrivacyGroup)}" aria-haspopup="true">
            <span>${esc(cfg.nav.privacyGroup)}</span>
            <svg class="w-3.5 h-3.5 transition-transform duration-150 group-hover:rotate-180" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
          </button>
          <div class="nav-dropdown opacity-0 pointer-events-none translate-y-1 group-hover:opacity-100 group-hover:pointer-events-auto group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:pointer-events-auto group-focus-within:translate-y-0 transition-all duration-150 absolute right-0 top-full pt-3 z-50 w-[316px]">
            <div class="bg-[#FAF9F6] border border-hairline shadow-[0_18px_44px_rgba(0,0,0,0.08)] py-2">
${cfg.privacyItems.map(ddItemHtml).join('\n')}
            </div>
          </div>
        </div>
      </nav>

      <button type="button" onclick="document.getElementById('mobile-menu').classList.toggle('hidden')" class="md:hidden p-2 -mr-2 text-ink" aria-label="${esc(cfg.menuAria)}">
        <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16"/><path d="M4 12h16"/><path d="M4 19h16"/></svg>
      </button>
    </div>

    <div id="mobile-menu" class="hidden md:hidden bg-white border-b border-hairline px-6 py-5 max-h-[82vh] overflow-y-auto">
      <div class="flex flex-col space-y-4 text-[14px] font-light">
        <div class="flex flex-col space-y-1">
          <div class="text-[10px] font-mono uppercase tracking-widest text-muted pb-1">${esc(cfg.footerCols.studio)}</div>
${cfg.frameItems.map(i => mobileLink(i.slug, i.short)).join('\n')}
${cfg.mobileExtra.map(i => mobileLink(i.slug, i.short)).join('\n')}
        </div>
        <div class="pt-3 border-t border-hairline flex flex-col space-y-1">
          <div class="text-[10px] font-mono uppercase tracking-widest text-muted pb-1">${esc(cfg.footerCols.privacy)}</div>
${cfg.privacyItems.map(i => mobileLink(i.slug, i.short)).join('\n')}
        </div>
        <div class="pt-3 border-t border-hairline flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] font-mono text-muted">
          ${renderLangLinks(locale, page.slug)}
        </div>
      </div>
    </div>
  </header>
  <script>(function(){if(window.__recneoToggleNav)return;window.__recneoToggleNav=function(btn){var dd=btn.parentElement.querySelector('.nav-dropdown');var open=dd&&dd.classList.contains('is-open');document.querySelectorAll('.nav-dropdown.is-open').forEach(function(el){el.classList.remove('is-open');});if(dd&&!open)dd.classList.add('is-open');};document.addEventListener('click',function(e){if(!e.target.closest('.nav-dd-wrap')){document.querySelectorAll('.nav-dropdown.is-open').forEach(function(el){el.classList.remove('is-open');});}});})();</script>
  <!-- /RECNEO:HEADER -->`;
}

function renderFooter(locale, page) {
  const cfg = LOCALES[locale];
  const studioLinks = [
    ...cfg.frameItems.map(i => ({ slug: i.slug, label: i.short })),
    ...cfg.mobileExtra.map(i => ({ slug: i.slug, label: i.short })),
  ];
  const privacyLinks = cfg.privacyItems.map(i => ({ slug: i.slug, label: i.short }));

  const liHtml = ({ slug, label }) => {
    const cls = slug === page.slug ? 'text-ink font-normal' : 'hover:text-ink transition-colors';
    return `            <li><a href="${pageUrl(locale, slug)}" class="${cls}">${esc(label)}</a></li>`;
  };

  const copyrightHtml = `<div class="flex flex-wrap items-center gap-3">
          <span>© Recneo</span>
          <span class="text-hairline">·</span>
          <a href="https://www.boxframe.cn/en/" target="_blank" rel="noopener" title="${esc(cfg.friendTitle)}" class="hover:text-ink transition-colors">BoxFrame</a>
        </div>`;

  return `<!-- RECNEO:FOOTER -->
  <footer class="bg-white border-t border-hairline text-[13px]">
    <div class="max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14 py-16 lg:py-20">
      <div class="grid grid-cols-2 md:grid-cols-4 gap-x-8 lg:gap-x-12 gap-y-10 pb-12 border-b border-hairline">
        <div class="col-span-2 space-y-3">
          <a href="${cfg.homeHref}" class="inline-block text-[14px] font-medium tracking-[0.26em] uppercase text-ink">RECNEO</a>
          <div class="text-[13px] font-light text-muted max-w-xs">${esc(cfg.tagline)}</div>
        </div>
        <div class="space-y-3">
          <div class="text-[11px] font-mono uppercase tracking-widest text-ink">${esc(cfg.footerCols.studio)}</div>
          <ul class="space-y-2.5 text-muted font-light">
${studioLinks.map(liHtml).join('\n')}
          </ul>
        </div>
        <div class="space-y-3">
          <div class="text-[11px] font-mono uppercase tracking-widest text-ink">${esc(cfg.footerCols.privacy)}</div>
          <ul class="space-y-2.5 text-muted font-light">
${privacyLinks.map(liHtml).join('\n')}
          </ul>
        </div>
      </div>
      <div class="pt-8 flex flex-wrap items-center justify-between gap-4 text-[12px] text-muted">
        ${copyrightHtml}
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-[11px]">
          <span>${esc(cfg.localBadge)}</span>
          <span class="text-hairline">|</span>
          ${renderLangLinks(locale, page.slug)}
        </div>
      </div>
    </div>
  </footer>
  <!-- /RECNEO:FOOTER -->`;
}

function renderSitemap() {
  const entries = [];
  for (const locale of LOCALE_ORDER) {
    for (const page of PAGES) {
      if (!localeHasPage(locale, page.slug)) continue;
      const availableLocales = LOCALE_ORDER.filter(l => localeHasPage(l, page.slug));
      const enUrl = `${SITE_ORIGIN}${pageUrl('en', page.slug)}`;
      const loc = `${SITE_ORIGIN}${pageUrl(locale, page.slug)}`;
      const altLinks = availableLocales
        .map(l => `    <xhtml:link rel="alternate" hreflang="${l}" href="${SITE_ORIGIN}${pageUrl(l, page.slug)}" />`)
        .join('\n');
      entries.push(`  <url>
    <loc>${loc}</loc>
    <lastmod>${LASTMOD}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>${page.priority}</priority>
${altLinks}
    <xhtml:link rel="alternate" hreflang="x-default" href="${enUrl}" />
  </url>`);
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries.join('\n')}
</urlset>
`;
}

function syncFile(locale, page) {
  const relPath = locale === 'en' ? `${page.slug}.html` : `${locale}/${page.slug}.html`;
  const absPath = path.join(ROOT, relPath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`Missing page: ${relPath}`);
  }
  const orig = fs.readFileSync(absPath, 'utf8');
  let next = orig;

  const headerBlock = renderHeader(locale, page);
  const footerBlock = renderFooter(locale, page);

  const markedHeaderRe = /<!-- RECNEO:HEADER -->[\s\S]*?<!-- \/RECNEO:HEADER -->/;
  const rawHeaderRe = /<header\b[\s\S]*?<\/header>/;
  if (markedHeaderRe.test(next)) {
    next = next.replace(markedHeaderRe, headerBlock);
  } else if (rawHeaderRe.test(next)) {
    next = next.replace(rawHeaderRe, headerBlock);
  } else {
    throw new Error(`No <header> found in ${relPath}`);
  }

  const markedFooterRe = /<!-- RECNEO:FOOTER -->[\s\S]*?<!-- \/RECNEO:FOOTER -->/;
  const rawFooterRe = /<footer\b[\s\S]*?<\/footer>/;
  if (markedFooterRe.test(next)) {
    next = next.replace(markedFooterRe, footerBlock);
  } else if (rawFooterRe.test(next)) {
    next = next.replace(rawFooterRe, footerBlock);
  } else {
    throw new Error(`No <footer> found in ${relPath}`);
  }

  if (next !== orig) {
    if (!CHECK_ONLY) fs.writeFileSync(absPath, next, 'utf8');
    return { relPath, changed: true };
  }
  return { relPath, changed: false };
}

let changedCount = 0;
let totalPages = 0;
const outOfSync = [];

for (const locale of LOCALE_ORDER) {
  for (const page of PAGES) {
    if (!localeHasPage(locale, page.slug)) continue;
    totalPages++;
    const res = syncFile(locale, page);
    if (res.changed) {
      changedCount++;
      outOfSync.push(res.relPath);
    }
  }
}

const sitemapPath = path.join(ROOT, 'sitemap.xml');
const nextSitemap = renderSitemap();
const prevSitemap = fs.existsSync(sitemapPath) ? fs.readFileSync(sitemapPath, 'utf8') : '';
if (nextSitemap !== prevSitemap) {
  changedCount++;
  outOfSync.push('sitemap.xml');
  if (!CHECK_ONLY) fs.writeFileSync(sitemapPath, nextSitemap, 'utf8');
}

if (CHECK_ONLY) {
  if (outOfSync.length) {
    console.error(`Out of sync (${outOfSync.length}): ${outOfSync.join(', ')}`);
    process.exit(1);
  }
  console.log(`All ${totalPages} pages + sitemap.xml are in sync.`);
} else {
  console.log(`Compiled ${totalPages} HTML pages + sitemap.xml (${changedCount} files updated).`);
}
