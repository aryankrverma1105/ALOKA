import React, { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Menu, Minus, Plus, Search, ShoppingBag, Trash2, User, X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { apiRequest, formatINR } from '../../lib/api';
import { PillButton, PillLink } from '../ui/PillButton';

const MEGA_CATEGORIES = [
  { label: 'Table Lamps', slug: 'table-lamps', image: '/media/cat-table.jpg' },
  { label: 'Floor Lamps', slug: 'floor-lamps', image: '/media/cat-floor.jpg' },
  { label: 'Pendant Lights', slug: 'pendant-lights', image: '/media/cat-pendant.jpg' },
  { label: 'Wall Sconces', slug: 'wall-sconces', image: '/media/cat-sconce.jpg' },
  { label: 'Chandeliers', slug: 'ceiling-lights', image: '/media/cat-chandelier.jpg' },
  { label: 'Portable Lamps', slug: 'linear-architectural', image: '/media/cat-portable.jpg' },
];

export function StorefrontLayout() {
  const { items, drawerOpen, setDrawerOpen, totalQuantity, subtotalPaise, updateQty, removeItem, checkoutBusy, checkoutError, proceedToShopifyCheckout } = useCart();
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const isHome = location.pathname === '/';
  const [scrolled, setScrolled] = useState(false);
  const [megaOpen, setMegaOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMegaOpen(false);
    setSearchOpen(false);
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  const searchResults = useQuery({
    queryKey: ['nav-search', searchQuery],
    queryFn: () =>
      apiRequest<{ data: Array<{ id: string; slug: string; title: string; images: Array<{ url: string }>; variants: Array<{ pricePaise: number }> }> }>(
        `/products?search=${encodeURIComponent(searchQuery.trim())}&limit=6`
      ),
    enabled: searchOpen && searchQuery.trim().length >= 2,
    retry: false,
  });

  const transparentMode = isHome && !scrolled && !megaOpen && !searchOpen && !mobileOpen;
  const freeShippingThresholdPaise = 2500000;
  const freeShippingRemaining = Math.max(0, freeShippingThresholdPaise - subtotalPaise);
  const gstPaise = Math.round(subtotalPaise * 0.18);

  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)]">
      {/* Announcement Strip */}
      <div className="bg-[var(--night)] px-4 py-2 text-center text-[11px] uppercase tracking-[0.16em] text-[var(--paper)]">
        Complimentary insured white-glove delivery across India on orders above ₹25,000
      </div>

      {/* Transparent-to-Frosted Sticky Navbar */}
      <header
        onMouseLeave={() => setMegaOpen(false)}
        className={`sticky top-0 z-40 transition-colors duration-300 ${
          transparentMode
            ? 'border-b border-white/10 bg-[var(--night)]/75 text-[var(--paper)] backdrop-blur-md'
            : 'border-b border-[var(--stone)] bg-[var(--paper)]/95 text-[var(--ink)] backdrop-blur-md'
        }`}
      >
        <div className="aloka-container flex h-[72px] items-center justify-between gap-4">
          {/* Mobile Menu Trigger */}
          <button
            type="button"
            aria-label="Open navigation menu"
            onClick={() => setMobileOpen(true)}
            className="-ml-2 flex h-11 w-11 cursor-pointer items-center justify-center lg:hidden"
          >
            <Menu className="h-5 w-5" strokeWidth={1.5} />
          </button>

          {/* Desktop Left Links */}
          <nav aria-label="Primary" className="hidden items-center gap-8 text-sm tracking-wide lg:flex">
            <Link to="/shop" className="py-2 transition-opacity duration-150 hover:opacity-70">Shop</Link>
            <button
              type="button"
              onMouseEnter={() => setMegaOpen(true)}
              onClick={() => setMegaOpen((v) => !v)}
              className="cursor-pointer py-2 transition-opacity duration-150 hover:opacity-70"
            >
              Categories
            </button>
            <Link to="/collections" className="py-2 transition-opacity duration-150 hover:opacity-70">Collections</Link>
            <Link to="/story" className="py-2 transition-opacity duration-150 hover:opacity-70">Studio</Link>
          </nav>

          {/* Center Spaced Wordmark */}
          <Link to="/" aria-label="ALOKA Home" className="whitespace-nowrap font-display text-xl font-normal uppercase tracking-[0.26em] md:text-2xl">
            ALOKA
          </Link>

          {/* Right Utility Actions */}
          <div className="flex items-center gap-2 text-sm md:gap-5">
            <button
              type="button"
              aria-label="Search luminaires"
              onClick={() => setSearchOpen((v) => !v)}
              className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center gap-2 hover:opacity-70"
            >
              <Search className="h-[18px] w-[18px]" strokeWidth={1.5} />
              <span className="hidden md:inline">Search</span>
            </button>

            <Link
              to={user?.userType === 'ADMIN' ? '/admin' : user?.userType === 'STAFF' ? '/staff' : '/account'}
              aria-label="Account"
              className="hidden min-h-[44px] min-w-[44px] items-center justify-center gap-2 hover:opacity-70 sm:flex"
            >
              <User className="h-[18px] w-[18px]" strokeWidth={1.5} />
              <span className="hidden md:inline">{user ? user.name.split(' ')[0] : 'Account'}</span>
            </Link>

            <button
              type="button"
              aria-label={`Shopping bag with ${totalQuantity} items`}
              onClick={() => setDrawerOpen(true)}
              className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center gap-2 hover:opacity-70"
            >
              <ShoppingBag className="h-[18px] w-[18px]" strokeWidth={1.5} />
              <span className="text-xs font-medium tracking-wider">({totalQuantity})</span>
            </button>
          </div>
        </div>

        {/* Desktop 6-Column Visual Mega Menu */}
        {megaOpen && (
          <div className="hidden border-t border-[var(--stone)] bg-[var(--paper)] text-[var(--ink)] lg:block">
            <div className="aloka-container grid grid-cols-6 gap-5 py-8">
              {MEGA_CATEGORIES.map((cat) => (
                <Link key={cat.slug} to={`/shop?category=${cat.slug}`} className="group block space-y-2.5">
                  <div className="aspect-[4/5] overflow-hidden rounded-[2px] bg-[var(--paper-2)]">
                    <img src={cat.image} alt={cat.label} className="aloka-media-zoom h-full w-full object-cover" />
                  </div>
                  <p className="text-sm font-medium group-hover:text-[var(--ink-2)]">{cat.label}</p>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Live Search Overlay */}
        {searchOpen && (
          <div className="border-t border-[var(--stone)] bg-[var(--paper)] text-[var(--ink)]">
            <div className="aloka-container space-y-6 py-6">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (searchQuery.trim()) navigate(`/shop?search=${encodeURIComponent(searchQuery.trim())}`);
                }}
                className="flex items-center gap-3 border-b border-[var(--ink)]/25 pb-3"
              >
                <Search className="h-5 w-5 text-[var(--ink-2)]" strokeWidth={1.5} />
                <input
                  type="search"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search table lamps, alabaster, brass sconces..."
                  className="flex-1 bg-transparent text-base placeholder:text-[var(--ink-3)] focus:outline-none md:text-lg"
                />
                <button type="button" aria-label="Close search" onClick={() => setSearchOpen(false)} className="cursor-pointer p-2">
                  <X className="h-5 w-5" />
                </button>
              </form>
              {searchQuery.trim().length >= 2 && (
                <div className="grid grid-cols-2 gap-4 md:grid-cols-6">
                  {(searchResults.data?.data || []).map((prod) => (
                    <Link key={prod.id} to={`/products/${prod.slug}`} className="group space-y-2">
                      <div className="aspect-[4/5] overflow-hidden rounded-[2px] bg-[var(--paper-2)]">
                        {prod.images[0]?.url && <img src={prod.images[0].url} alt={prod.title} className="aloka-media-zoom h-full w-full object-cover" />}
                      </div>
                      <p className="line-clamp-1 text-xs font-medium">{prod.title}</p>
                      <p className="text-xs text-[var(--ink-2)]">{formatINR(prod.variants[0]?.pricePaise ?? 0)}</p>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Full-Screen Mobile Navigation */}
      {mobileOpen && (
        <div role="dialog" aria-modal="true" aria-label="Mobile Navigation" className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[var(--paper)] p-6 text-[var(--ink)]">
          <div className="flex items-center justify-between border-b border-[var(--stone)] pb-6">
            <span className="font-display text-xl uppercase tracking-[0.26em]">ALOKA</span>
            <button type="button" aria-label="Close navigation menu" onClick={() => setMobileOpen(false)} className="flex h-11 w-11 cursor-pointer items-center justify-center">
              <X className="h-6 w-6" />
            </button>
          </div>
          <nav className="flex flex-col gap-5 py-8 font-display text-2xl">
            <Link to="/shop" className="py-1">All Luminaires</Link>
            {MEGA_CATEGORIES.map((cat) => (
              <Link key={cat.slug} to={`/shop?category=${cat.slug}`} className="py-1 text-[var(--ink-2)]">{cat.label}</Link>
            ))}
            <hr className="my-2 border-[var(--stone)]" />
            <Link to="/story" className="font-sans text-base">Our Studio</Link>
            <Link to="/contact" className="font-sans text-base">Trade & Concierge</Link>
            <Link to="/admin" className="font-sans text-base">Admin Portal</Link>
            <Link to="/staff" className="font-sans text-base">Staff ERP Portal</Link>
          </nav>
        </div>
      )}

      {/* Main Content */}
      <main>
        <Outlet />
      </main>

      {/* Editorial Footer (--night) */}
      <footer className="border-t border-white/10 bg-[var(--night)] text-[var(--paper)]">
        <div className="aloka-container grid grid-cols-1 gap-12 py-16 md:grid-cols-12 md:py-24">
          <div className="space-y-5 md:col-span-5">
            <p className="font-display text-2xl uppercase tracking-[0.26em]">ALOKA</p>
            <p className="max-w-md text-sm leading-relaxed text-[var(--stone)]">
              Light, radiance, and clarity. Architectural and sculptural lighting crafted in India for modern homes, studios, and hospitality spaces.
            </p>
            <div className="space-y-1 pt-2 text-xs text-[var(--ink-3)]">
              <p>Indiranagar Design District, Bengaluru 560038</p>
              <p>studio@aloka.in · +91 80 4123 8900</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-7">
            <div className="space-y-4">
              <h3 className="font-sans text-xs uppercase tracking-[0.18em] text-[var(--ink-3)]">Luminaires</h3>
              <ul className="space-y-2.5 text-sm text-[var(--stone)]">
                <li><Link to="/shop" className="hover:text-white">All Lighting</Link></li>
                <li><Link to="/shop?category=table-lamps" className="hover:text-white">Table Lamps</Link></li>
                <li><Link to="/shop?category=floor-lamps" className="hover:text-white">Floor Lamps</Link></li>
                <li><Link to="/shop?category=pendant-lights" className="hover:text-white">Pendant Lights</Link></li>
              </ul>
            </div>
            <div className="space-y-4">
              <h3 className="font-sans text-xs uppercase tracking-[0.18em] text-[var(--ink-3)]">Studio</h3>
              <ul className="space-y-2.5 text-sm text-[var(--stone)]">
                <li><Link to="/story" className="hover:text-white">Our Craft</Link></li>
                <li><Link to="/collections" className="hover:text-white">Collections</Link></li>
                <li><Link to="/contact" className="hover:text-white">Trade & Concierge</Link></li>
              </ul>
            </div>
            <div className="space-y-4">
              <h3 className="font-sans text-xs uppercase tracking-[0.18em] text-[var(--ink-3)]">Operations</h3>
              <ul className="space-y-2.5 text-sm text-[var(--stone)]">
                <li><Link to="/admin" className="hover:text-white">Admin Portal</Link></li>
                <li><Link to="/staff" className="hover:text-white">Staff ERP Portal</Link></li>
                <li><Link to="/account" className="hover:text-white">Account</Link></li>
              </ul>
            </div>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="aloka-container flex flex-col items-center justify-between gap-4 py-6 text-xs text-[var(--ink-3)] sm:flex-row">
            <p>© {new Date().getFullYear()} ALOKA Lighting Pvt. Ltd. All rights reserved.</p>
            <p>Shopify Headless Commerce · PostgreSQL Manufacturing ERP</p>
          </div>
        </div>
      </footer>

      {/* Cart Drawer (Exact reference styling + Shopify checkout) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Shopping Bag">
          <div className="fixed inset-0 bg-black/45 backdrop-blur-[2px]" onClick={() => setDrawerOpen(false)} />
          <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[var(--stone)] bg-[var(--paper)] text-[var(--ink)]">
            <div className="flex items-center justify-between border-b border-[var(--stone)] px-6 py-5">
              <div>
                <h2 className="font-display text-xl">Your Bag</h2>
                <p className="text-xs text-[var(--ink-2)]">{totalQuantity} luminaire(s)</p>
              </div>
              <button type="button" aria-label="Close bag" onClick={() => setDrawerOpen(false)} className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--paper-2)]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="border-b border-[var(--stone)] bg-[var(--paper-2)] px-6 py-3 text-xs text-[var(--ink-2)]">
              {freeShippingRemaining === 0 && subtotalPaise > 0
                ? 'Your order qualifies for complimentary insured delivery across India.'
                : `Add ${formatINR(freeShippingRemaining)} more for complimentary white-glove delivery.`}
            </div>
            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
              {items.length === 0 ? (
                <div className="space-y-4 py-16 text-center">
                  <p className="text-sm text-[var(--ink-2)]">Your bag is currently empty.</p>
                  <PillLink to="/shop" variant="secondary" className="mx-auto">Explore Luminaires</PillLink>
                </div>
              ) : (
                items.map((item) => (
                  <div key={item.variantId} className="flex gap-4 border-b border-[var(--stone)]/60 pb-5">
                    <img src={item.imageUrl} alt={item.productTitle} className="aspect-[4/5] w-20 shrink-0 rounded-[2px] bg-[var(--paper-2)] object-cover" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium leading-snug">{item.productTitle}</p>
                        <button type="button" aria-label={`Remove ${item.productTitle}`} onClick={() => removeItem(item.variantId)} className="cursor-pointer p-1.5 text-[var(--ink-3)] hover:text-red-700">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <p className="text-xs text-[var(--ink-2)]">{item.variantTitle} · {item.sku}</p>
                      <div className="flex items-center justify-between pt-2">
                        <div className="inline-flex items-center rounded-full border border-[var(--stone)]">
                          <button type="button" aria-label="Decrease quantity" onClick={() => updateQty(item.variantId, item.quantity - 1)} className="flex h-8 w-8 cursor-pointer items-center justify-center"><Minus className="h-3.5 w-3.5" /></button>
                          <span className="px-2.5 text-xs font-medium">{item.quantity}</span>
                          <button type="button" aria-label="Increase quantity" onClick={() => updateQty(item.variantId, item.quantity + 1)} className="flex h-8 w-8 cursor-pointer items-center justify-center"><Plus className="h-3.5 w-3.5" /></button>
                        </div>
                        <p className="text-sm font-medium">{formatINR(item.pricePaise * item.quantity)}</p>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
            {items.length > 0 && (
              <div className="space-y-4 border-t border-[var(--stone)] bg-[var(--paper-2)] p-6">
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between text-[var(--ink-2)]"><span>Subtotal</span><span>{formatINR(subtotalPaise)}</span></div>
                  <div className="flex justify-between text-[var(--ink-2)]"><span>Estimated GST (18%)</span><span>{formatINR(gstPaise)}</span></div>
                  <div className="flex justify-between border-t border-[var(--stone)] pt-1.5 font-medium"><span>Estimated Total</span><span>{formatINR(subtotalPaise + gstPaise)}</span></div>
                </div>
                {checkoutError && <div className="rounded-[2px] border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">{checkoutError}</div>}
                <PillButton className="w-full" disabled={checkoutBusy} onClick={proceedToShopifyCheckout}>
                  {checkoutBusy ? 'Connecting Shopify Checkout…' : 'Proceed to Shopify Checkout'}
                </PillButton>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
