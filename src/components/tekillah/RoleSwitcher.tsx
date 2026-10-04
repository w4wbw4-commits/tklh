import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { ShieldCheck, Building2, Home, ChevronUp, X } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { usersService } from "@/domain";
import { useTranslation } from "react-i18next";
import { isAllowlistedAdmin } from "@/lib/admins";
import { Button } from "@/components/ui/button";


/**
 * RoleSwitcher — floating quick-switch panel visible only to admins.
 * Lets the same admin account jump seamlessly between Admin Console,
 * Partner Dashboard, and the public site to test both experiences.
 */
export const RoleSwitcher = () => {
  const { user } = useAuth();
  const { i18n } = useTranslation();
  const { pathname } = useLocation();
  const isAr = i18n.language?.startsWith("ar");
  const [isAdmin, setIsAdmin] = useState(false);
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);

  const clampPosition = (x: number, y: number) => ({
    x: Math.max(8, Math.min(x, window.innerWidth - (containerRef.current?.offsetWidth ?? 256) - 8)),
    y: Math.max(8, Math.min(y, window.innerHeight - (containerRef.current?.offsetHeight ?? 48) - 8)),
  });

  useEffect(() => {
    const resize = () => setPosition((current) => current ? clampPosition(current.x, current.y) : null);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  const startDrag = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    const bounds = containerRef.current?.getBoundingClientRect();
    if (!bounds) return;
    suppressClick.current = false;
    gesture.current = { x: event.clientX, y: event.clientY, left: bounds.left, top: bounds.top, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveDrag = (event: PointerEvent<HTMLButtonElement>) => {
    const current = gesture.current;
    if (!current) return;
    const dx = event.clientX - current.x;
    const dy = event.clientY - current.y;
    if (!current.moved && Math.hypot(dx, dy) < 6) return;
    current.moved = true;
    suppressClick.current = true;
    setOpen(false);
    setPosition(clampPosition(current.left + dx, current.top + dy));
  };

  const endDrag = () => { gesture.current = null; };

  useEffect(() => {
    if (!user) {
      setIsAdmin(false);
      return;
    }
    if (isAllowlistedAdmin(user)) {
      setIsAdmin(true);
      return;
    }
    (async () => {
      setIsAdmin(await usersService.hasRole(user.id, "admin"));
    })();
  }, [user]);

  // Hide on auth pages — switcher is for authenticated admins only.
  if (!isAdmin || hidden || pathname.startsWith("/auth")) return null;

  const items = [
    {
      to: "/admin",
      label: isAr ? "لوحة المسؤول" : "Admin Console",
      icon: ShieldCheck,
      active: pathname.startsWith("/admin"),
    },
    {
      to: "/partner",
      label: isAr ? "بوابة الشريك" : "Partner Dashboard",
      icon: Building2,
      active: pathname.startsWith("/partner") || pathname.startsWith("/vendor"),
    },
    {
      to: "/",
      label: isAr ? "العرض العام" : "Public Site",
      icon: Home,
      active: pathname === "/",
    },
  ];

  return (
    <div
      ref={containerRef}
      className={`fixed z-50 w-64 max-w-[calc(100vw-1rem)] ${position ? "" : "bottom-5"} ${isAr ? "text-left" : "text-right"}`}
      style={position ? { left: position.x, top: position.y } : { [isAr ? "left" : "right"]: "1rem" }}
    >
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="panel"
            initial={{ opacity: 0, y: 16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.95 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className={`absolute inset-x-0 max-h-[calc(100vh-5rem)] overflow-y-auto rounded-2xl border border-gold/30 bg-card/95 p-3 shadow-[0_18px_40px_-12px_hsl(var(--green)/0.4)] backdrop-blur-xl ${position && position.y < window.innerHeight / 2 ? "top-full mt-2" : "bottom-full mb-2"}`}
          >
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-primary-deep">
                {isAr ? "تبديل سريع للأدوار" : "Quick role switch"}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setHidden(true)}
                aria-label={isAr ? "إخفاء" : "Hide"}
                className="grid h-6 w-6 place-items-center rounded-full text-foreground/50 transition-colors hover:bg-muted hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
            <ul className="flex flex-col gap-1">
              {items.map(({ to, label, icon: Icon, active }) => (
                <li key={to}>
                  <Link
                    to={to}
                    onClick={() => setOpen(false)}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                      active
                        ? "bg-primary-deep text-primary-foreground shadow-md"
                        : "text-foreground/75 hover:bg-muted"
                    }`}
                  >
                    <span
                      className={`grid h-8 w-8 place-items-center rounded-lg ${
                        active
                          ? "bg-primary-foreground text-primary-deep"
                          : "bg-muted text-primary-deep"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="flex-1">{label}</span>
                    {active && (
                      <span className="text-[10px] font-bold text-gold">
                        ●
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-2 px-2 text-[10px] text-foreground/50">
              {isAr
                ? "هذه اللوحة مرئية للمسؤولين فقط."
                : "Visible to admins only."}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      <Button
        type="button"
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
        onClick={(event) => {
          if (suppressClick.current && event.detail !== 0) {
            suppressClick.current = false;
            return;
          }
          setOpen((v) => !v);
        }}
        className={`inline-flex h-auto touch-none select-none cursor-grab items-center gap-2 rounded-full border border-gold/50 bg-primary-deep px-4 py-3 text-primary-foreground shadow-[0_10px_24px_-6px_hsl(var(--green)/0.55)] hover:bg-primary-deep active:cursor-grabbing ${isAr ? "" : "ml-auto"}`}
        aria-expanded={open}
        aria-label={isAr ? "تبديل الأدوار" : "Switch role"}
      >
        <ShieldCheck className="h-4 w-4" />
        <span className="text-xs font-bold">
          {isAr ? "تبديل الدور" : "Switch role"}
        </span>
        <motion.span
          animate={{ rotate: open ? 0 : 180 }}
          transition={{ duration: 0.2 }}
          className="grid h-5 w-5 place-items-center"
        >
          <ChevronUp className="h-3.5 w-3.5" />
        </motion.span>
      </Button>
    </div>
  );
};
