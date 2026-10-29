// Storefront-style product card for a curated package: the reusable tile rendered by Packages.tsx in its grid
// view and by PackageEditor.tsx's live preview rail. Pricing, savings and stock derive from packagesData.ts so the
// card always agrees with the list and editor rails; bookmark, quick-view and added-to-cart state are local.
import React, { useEffect, useState } from 'react';
import { Bookmark, Image as ImageIcon, Package, ShoppingBag, Star } from 'lucide-react';
import { PkgThumb } from './PkgThumb';
import {
  CuratedPackage,
  LKR,
  benchmarkTotal,
  bundlesLeft,
  catalogItem,
  money,
  savingsPct,
  stockState,
} from './packagesData';

// ------------------------------------------------------------------ inline cart glyph and shared derivations

/** Cart glyph drawn inline so the add button matches the storefront icon set at any size. */
const CartAddIcon = ({ size = 16, color = '#094777' }: { size?: number; color?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0">
    <path d="M2.5 4.5h3.2l1.1 4" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M5.8 8h15c0.6 0 1 0.5 0.9 1.1l-1.4 6c-0.1 0.6-0.6 1-1.2 1H8.3c-0.6 0-1.1-0.4-1.2-1L5.8 8z" fill={color} />
    <path d="M13.2 10.2v3.8M11.3 12.1h3.8" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="9.2" cy="18.8" r="1.5" fill="white" stroke={color} strokeWidth="1.6" />
    <circle cx="16.5" cy="18.8" r="1.5" fill="white" stroke={color} strokeWidth="1.6" />
  </svg>
);

/** Props for the package card: the package to print, the storefront actions it triggers, and media sizing. */
export interface PackageCardProps {
  pkg: CuratedPackage;
  /** Body click opens the PDP. Omitted when the host has no route to land on. */
  onOpen?: (p: CuratedPackage) => void;
  onAddToCart: (p: CuratedPackage) => void;
  onBuyNow: (p: CuratedPackage) => void;
  /** Media box sizing. The storefront grid prints a fixed-height plate; the editor's rail card prints a taller 5:6 crop. */
  mediaClass?: string;
  className?: string;
  style?: React.CSSProperties;
}

const media = (p: CuratedPackage) => {
  const fallback = catalogItem(p.core[0]);
  // Hero image and crop come from the first gallery shot, else the first core item.
  return { img: p.gallery[0]?.img ?? fallback.img, focus: p.gallery[0]?.focus ?? fallback.focus };
};

/** The counter line the storefront prints under the media; capsules with no sales yet print nothing. */
const proof = (p: CuratedPackage) => (/ bought this item$/i.test(p.buyers.trim()) ? p.buyers.trim() : '');

/** The strip under the story: the gallery shots the hero is not already showing. */
function thumbs(p: CuratedPackage) {
  // Gallery shots past the hero when present, else fall back to every core item's photo.
  const shots = p.gallery.length
    ? p.gallery.slice(1)
    : p.core.map((sku) => catalogItem(sku));
  // Print at most four tiles; the return counts any shots clipped beyond them.
  const tiles = shots.slice(0, 4).map((s) => ({ img: s.img, focus: s.focus }));
  return { tiles, extra: Math.max(0, shots.length - tiles.length) };
}

// ------------------------------------------------------------------ storefront card body

export default function PackageCard({ pkg, onOpen, onAddToCart, onBuyNow, mediaClass = 'h-[180px]', className, style }: PackageCardProps) {
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [isQuickViewOpen, setIsQuickViewOpen] = useState(false);
  const [isAdded, setIsAdded] = useState(false);

  // A non-empty core list gates the strikethrough benchmark price on the card face.
  const out = pkg.core.length ? pkg.core : [];
  // Sold-out reads from the limited-run stock bucket, not from a component count.
  const soldOut = stockState(pkg) === 'out';
  // The NEW ribbon covers a capsule created within 30 days that still has stock.
  const isNew = pkg.createdAgo <= 30 && !soldOut;
  const discount = savingsPct(pkg);
  const line = proof(pkg);
  const shot = media(pkg);
  const { tiles, extra } = thumbs(pkg);

  const add = () => {
    onAddToCart(pkg);
    setIsAdded(true);
    // Flash the added glyph for 1.5s, then revert the button.
    setTimeout(() => setIsAdded(false), 1500);
  };

  return (
    <>
      <div
        onClick={() => onOpen?.(pkg)}
        style={{ borderRadius: '10px', boxShadow: '0px 4px 4px -4px rgba(16, 24, 40, 0.08)', ...style }}
        className={`flex flex-col group cursor-pointer bg-white border border-[#EAECF0] overflow-hidden hover:shadow-lg transition-all duration-300 relative select-none w-full max-w-full shrink-0 rounded-[10px] ${className || ''}`}
      >
        {/* upper half: keepsake media */}
        <div className={`relative w-full ${mediaClass} bg-[#F2F4F7] overflow-hidden shrink-0 rounded-t-[10px]`}>
          <div className="w-full h-full transition-transform duration-500 group-hover:scale-105">
            <PkgThumb img={shot.img} focus={shot.focus} className="w-full h-full" alt={pkg.name || 'Untitled package'} />
          </div>

          {isNew && (
            <div
              className="absolute top-0 bg-[#1b4a78] flex items-center justify-center z-10 pointer-events-none"
              style={{ width: '19.84px', height: '40px', left: '11.91px' }}
            >
              <span className="text-white text-[11px] font-bold tracking-wider -rotate-90 select-none whitespace-nowrap">NEW</span>
            </div>
          )}

          {soldOut && (
            <div
              className="absolute top-0 bg-[#787878] text-white text-[9px] font-semibold tracking-widest py-2 px-1 flex items-center justify-center z-10 pointer-events-none"
              style={{ left: '11.91px', writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
            >
              SOLD OUT
            </div>
          )}

          <div className="absolute z-10 top-[11px] right-[13px]">
            <button
              aria-label="Bookmark"
              onClick={(e) => {
                e.stopPropagation();
                setIsBookmarked((v) => !v);
              }}
              style={{ width: '25px', height: '25px', boxShadow: '0px 4px 4px -4px rgba(16, 24, 40, 0.08)' }}
              className="bg-white rounded-full flex items-center justify-center pointer-events-auto hover:scale-105 transition-transform cursor-pointer"
            >
              <Bookmark
                className={`transition-colors ${isBookmarked ? 'fill-black text-black' : 'text-black'}`}
                style={{ width: '10px', height: '10px' }}
              />
            </button>
          </div>

          {pkg.ratingOn && line && (
            <div
              style={{
                padding: '6px',
                background: 'rgba(255, 255, 255, 0.95)',
                boxShadow: '0px 1px 2px rgba(0, 0, 0, 0.05)',
                borderRadius: '4px',
                outline: '1px rgba(0, 0, 0, 0.05) solid',
                outlineOffset: '-1px',
                backdropFilter: 'blur(2px)',
              }}
              className="absolute left-[12px] bottom-[8px] flex items-center gap-[6px] z-10 transition-opacity duration-300 group-hover:opacity-0 pointer-events-none"
            >
              <ShoppingBag className="w-[14px] h-[14px] text-[#475467] shrink-0" />
              <span className="truncate text-[#344054] text-[10px] font-medium leading-[12px]">{line}</span>
            </div>
          )}

          <div className="absolute bottom-0 inset-x-0 z-10 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsQuickViewOpen(true);
              }}
              className="w-full flex items-center justify-center h-7 bg-[#f5f5f5]/90 hover:bg-[#e9ecef] transition-colors cursor-pointer"
            >
              <span className="font-sans font-medium text-[10px] tracking-[2px] text-[#094777] uppercase">Preview</span>
            </button>
          </div>
        </div>

        {/* lower half: identity, pricing, actions */}
        <div className="flex flex-col flex-1 bg-white justify-between relative px-[12.26px] pt-[8px] pb-[16px] min-h-0 rounded-b-[10px]">
          <div className="flex flex-col min-h-0">
            <div className="flex items-start justify-between gap-1 w-full">
              <h3 className="truncate flex-1 min-w-0 pr-1 group-hover:text-[#094777] transition-colors text-[#101828] text-[14px] font-semibold leading-[22px] tracking-[-0.4px]">
                {pkg.name || 'Untitled package'}
              </h3>
              {pkg.ratingOn && (
                <div className="flex items-center gap-1 shrink-0 mt-[4px]">
                  <Star className="w-[13px] h-[13px] fill-[#0A3866] text-[#0A3866]" />
                  <span className="text-[#101828] text-[12px] font-bold leading-[12px]">{pkg.rating.toFixed(1)}</span>
                  <span className="text-[#8896AB] text-[11px] leading-[12px]">({pkg.reviews})</span>
                </div>
              )}
            </div>

            <p className="line-clamp-2 mt-[4px] overflow-hidden text-[#667085] text-[10px] leading-[17px] max-h-[34.17px]">{pkg.story}</p>

            {/* Gallery strip: up to four focus crops of the shared shot, with a +N overflow badge on the last tile */}
            <div className="grid grid-cols-4 gap-[9px] mt-[10px]">
              {[0, 1, 2, 3].map((i) => {
                const t = tiles[i];
                const last = i === 3 && extra > 0;
                return (
                  <div key={i} className="relative aspect-square rounded-[8px] overflow-hidden bg-[#F2F4F7]">
                    {t ? (
                      <PkgThumb img={t.img} focus={t.focus} className="w-full h-full" alt="" />
                    ) : (
                      <ImageIcon className="w-1/2 h-1/2 text-[#D0D5DD] m-auto absolute inset-0" />
                    )}
                    {last && (
                      <span className="absolute inset-0 flex items-center justify-center text-[#101828] text-[17px] font-bold [text-shadow:0_1px_2px_rgba(255,255,255,0.85)]">
                        {extra}+
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Pricing and actions: bundle price, strikethrough benchmark and saving badge, then add/buy buttons */}
          <div className="flex flex-col shrink-0 mt-auto">
            <div className="border-t border-[#EAECF0] w-full mb-[10px]" />

            <div className="flex items-center justify-between mb-[10px] min-w-0 gap-1">
              <div className="flex items-baseline gap-1 min-w-0 flex-nowrap">
                <span className="whitespace-nowrap shrink-0 text-[#F5942F] text-[14px] font-semibold leading-[20px]">{money(pkg.base)}</span>
                {out.length > 0 && (
                  <span className="whitespace-nowrap shrink-0 text-[#9CA3AF] text-[10px] font-medium line-through leading-[20px]">
                    {LKR(benchmarkTotal(pkg))}
                  </span>
                )}
              </div>
              {discount > 0 && (
                <div className="shrink-0 whitespace-nowrap bg-red-500/10 rounded px-1.5 text-[#F62D2D] text-[10.5px] font-bold leading-[18px]">
                  {discount}% OFF
                </div>
              )}
            </div>

            <div className="flex items-center gap-[9.5px]">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  add();
                }}
                aria-label="Add to cart"
                title={isAdded ? 'Added!' : 'Add to cart'}
                className="w-[34px] h-[32.5px] rounded-[5px] border border-[#094777] bg-white shrink-0 flex items-center justify-center hover:bg-gray-50 active:scale-95 transition-all cursor-pointer"
              >
                {isAdded ? <span className="text-emerald-600 font-black text-xs">✓</span> : <CartAddIcon size={16} />}
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onBuyNow(pkg);
                }}
                disabled={soldOut}
                className="flex-1 h-[32.5px] rounded-[5px] bg-[#094777] hover:bg-[#073860] disabled:bg-slate-300 disabled:cursor-not-allowed active:scale-[0.99] text-white text-[10px] font-semibold leading-[20px] flex items-center justify-center transition-all cursor-pointer"
              >
                {soldOut ? 'Sold Out' : 'Buy Now'}
              </button>
            </div>
          </div>
        </div>
      </div>

      <QuickView pkg={pkg} open={isQuickViewOpen} onClose={() => setIsQuickViewOpen(false)} onAdd={add} onBuy={onBuyNow} isAdded={isAdded} />
    </>
  );
}

// ------------------------------------------------------------------ quick view overlay

/** The strip the shopper gets before committing to a capsule: what ships in the box and what it costs. */
function QuickView({
  pkg,
  open,
  onClose,
  onAdd,
  onBuy,
  isAdded,
}: {
  pkg: CuratedPackage;
  open: boolean;
  onClose: () => void;
  onAdd: () => void;
  onBuy: (p: CuratedPackage) => void;
  isAdded: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  const shot = media(pkg);
  const soldOut = stockState(pkg) === 'out';
  const left = bundlesLeft(pkg);
  // Customizer groups only surface when the personalization engine is on.
  const variants = pkg.customizerOn ? pkg.groups : [];

  return (
    <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ boxShadow: '0px 24px 48px -12px rgba(16, 24, 40, 0.25)' }}
        className="w-full max-w-3xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto bg-white rounded-[10px] border border-[#EAECF0]"
      >
        <div className="grid sm:grid-cols-[280px_1fr]">
          <div className="relative bg-[#F2F4F7]">
            <PkgThumb img={shot.img} focus={shot.focus} className="w-full h-[220px] sm:h-full min-h-[220px]" alt={pkg.name} />
            {pkg.gallery.length > 1 && (
              <div className="absolute bottom-3 left-3 flex items-center gap-1.5">
                {pkg.gallery.slice(1, 5).map((a) => (
                  <PkgThumb key={a.id} img={a.img} focus={a.focus} className="w-9 h-9 rounded-md border-2 border-white" alt="" />
                ))}
              </div>
            )}
          </div>

          <div className="p-5 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[9px] font-bold uppercase tracking-[2px] text-[#094777]">{pkg.category.split(' > ').pop()}</p>
                <h3 className="text-[17px] font-bold text-[#101828] mt-1 leading-snug">{pkg.name || 'Untitled package'}</h3>
              </div>
              <button onClick={onClose} aria-label="Close preview" className="shrink-0 text-[#667085] hover:text-[#101828] cursor-pointer text-lg leading-none px-1">
                ×
              </button>
            </div>

            {pkg.ratingOn && (
              <p className="flex items-center gap-1.5 mt-2">
                <Star className="w-[13px] h-[13px] fill-[#0A3866] text-[#0A3866]" />
                <b className="text-[12px] text-[#101828]">{pkg.rating.toFixed(1)}</b>
                <span className="text-[11px] text-[#8896AB]">({pkg.reviews} reviews)</span>
              </p>
            )}

            <div className="flex items-baseline gap-2 mt-3 flex-wrap">
              <span className="text-[20px] font-bold text-[#F5942F]">{money(pkg.base)}</span>
              {pkg.core.length > 0 && <span className="text-[12px] text-[#9CA3AF] line-through">{LKR(benchmarkTotal(pkg))}</span>}
              {savingsPct(pkg) > 0 && (
                <span className="text-[10px] font-bold text-[#F62D2D] bg-red-500/10 rounded px-1.5 py-0.5">{savingsPct(pkg)}% OFF</span>
              )}
            </div>

            <p className="text-[11px] text-[#667085] mt-2.5 leading-relaxed">{pkg.story}</p>

            <div className="mt-4 border-t border-[#EAECF0] pt-3">
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[1px] text-[#101828]">
                <Package className="w-3.5 h-3.5 text-[#094777]" />
                In the box ({pkg.core.length})
              </p>
              {/* Each row strikes the item's standalone shelf MSRP (LKR) against the single bundle headline price */}
              {pkg.core.length ? (
                <ul className="mt-2 space-y-1.5">
                  {pkg.core.map((sku) => {
                    const it = catalogItem(sku);
                    return (
                      <li key={sku} className="flex items-center gap-2.5 text-[11px] text-[#344054]">
                        <PkgThumb img={it.img} focus={it.focus} className="w-8 h-8 rounded shrink-0" alt="" />
                        <span className="min-w-0 flex-1 truncate">{it.name}</span>
                        <span className="shrink-0 text-[#9CA3AF] line-through">{LKR(it.msrp)}</span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-[11px] text-[#667085] mt-2">No base components linked yet · this capsule cannot ship.</p>
              )}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-lg bg-[#F9FAFB] border border-[#EAECF0] px-3 py-2.5">
                <p className="text-[9px] font-bold uppercase tracking-[1px] text-[#667085]">Personalization</p>
                <p className="text-[11px] font-semibold text-[#101828] mt-1 leading-snug">
                  {variants.length ? `${variants.length} dialog${variants.length === 1 ? '' : 's'} · ${variants[0].name}` : 'Fixed configuration'}
                </p>
              </div>
              <div className="rounded-lg bg-[#F9FAFB] border border-[#EAECF0] px-3 py-2.5">
                <p className="text-[9px] font-bold uppercase tracking-[1px] text-[#667085]">This run</p>
                <p className="text-[11px] font-semibold text-[#101828] mt-1 leading-snug">
                  {pkg.capacity === 0 ? 'Open-ended run' : soldOut ? 'Run sold out' : `${left} bundle${left === 1 ? '' : 's'} left`}
                </p>
              </div>
            </div>

            {pkg.addOns.length > 0 && (
              <p className="text-[10px] text-[#667085] mt-3 leading-relaxed">
                Up to {pkg.maxAddOns} companion{pkg.maxAddOns === 1 ? '' : 's'} at a bundle privilege:{' '}
                {pkg.addOns.map((a) => catalogItem(a.sku).name).join(', ')}
              </p>
            )}

            <div className="mt-5 flex items-center gap-[9.5px]">
              <button
                onClick={onAdd}
                aria-label="Add to cart"
                className="w-[38px] h-[36px] rounded-[5px] border border-[#094777] bg-white shrink-0 flex items-center justify-center hover:bg-gray-50 active:scale-95 transition-all cursor-pointer"
              >
                {isAdded ? <span className="text-emerald-600 font-black text-xs">✓</span> : <CartAddIcon size={17} />}
              </button>
              <button
                onClick={() => onBuy(pkg)}
                disabled={soldOut}
                className="flex-1 h-[36px] rounded-[5px] bg-[#094777] hover:bg-[#073860] disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                {soldOut ? 'Sold Out' : 'Buy Now'}
              </button>
            </div>
            <p className="text-[10px] text-[#667085] mt-2.5 leading-relaxed">
              Bundle pricing holds at {money(pkg.base)} · the presentation box and every item above ship together in one parcel.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
