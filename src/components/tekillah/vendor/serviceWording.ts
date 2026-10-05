// ---------------------------------------------------------------------------
// Wording that follows the partner's line of business. The portal used to be
// written for halls only ("أداء قاعتك", "Venue booking service"), which read
// wrong for photographers, caterers, decorators and car rentals.
// ---------------------------------------------------------------------------

export type ServiceCategory = "hall" | "catering" | "photography" | "dj" | "decor" | "cars" | "beauty";

export interface ServiceWording {
  /** "قاعتك" / "استوديوك" … used inside sentences. */
  possessive: string;
  /** Overview page subtitle. */
  overviewSubtitle: string;
  /** Notifications page subtitle. */
  notificationsSubtitle: string;
  /** Invoice line description (English, printed on the PDF). */
  invoiceLine: string;
  /** What a single booking is called. */
  bookingNoun: string;
}

const WORDING: Record<ServiceCategory, ServiceWording> = {
  hall: {
    possessive: "قاعتك",
    overviewSubtitle: "نظرة لحظية على أداء قاعتك — العوائد، الحجوزات، والتقويم",
    notificationsSubtitle: "كل التنبيهات المتعلقة بحسابك وقاعتك",
    invoiceLine: "Venue booking service",
    bookingNoun: "حجز قاعة",
  },
  catering: {
    possessive: "خدمة الضيافة",
    overviewSubtitle: "نظرة لحظية على أداء خدمة الضيافة — العوائد، الطلبات، والتقويم",
    notificationsSubtitle: "كل التنبيهات المتعلقة بحسابك وطلبات الضيافة",
    invoiceLine: "Catering service",
    bookingNoun: "طلب ضيافة",
  },
  photography: {
    possessive: "استوديوك",
    overviewSubtitle: "نظرة لحظية على أداء الاستوديو — العوائد، الجلسات، والتقويم",
    notificationsSubtitle: "كل التنبيهات المتعلقة بحسابك وجلسات التصوير",
    invoiceLine: "Photography / videography service",
    bookingNoun: "جلسة تصوير",
  },
  dj: {
    possessive: "خدمة الصوت",
    overviewSubtitle: "نظرة لحظية على أداء خدمة الصوت — العوائد، الحجوزات، والتقويم",
    notificationsSubtitle: "كل التنبيهات المتعلقة بحسابك وحجوزات الصوت",
    invoiceLine: "DJ / sound service",
    bookingNoun: "حجز صوت",
  },
  decor: {
    possessive: "خدمة التنسيق",
    overviewSubtitle: "نظرة لحظية على أداء خدمة التنسيق — العوائد، المشاريع، والتقويم",
    notificationsSubtitle: "كل التنبيهات المتعلقة بحسابك ومشاريع التنسيق",
    invoiceLine: "Decoration / styling service",
    bookingNoun: "مشروع تنسيق",
  },
  cars: {
    possessive: "أسطولك",
    overviewSubtitle: "نظرة لحظية على أداء الأسطول — العوائد، الحجوزات، والتقويم",
    notificationsSubtitle: "كل التنبيهات المتعلقة بحسابك وحجوزات السيارات",
    invoiceLine: "Vehicle rental service",
    bookingNoun: "حجز سيارة",
  },
  beauty: {
    possessive: "صالونك",
    overviewSubtitle: "نظرة لحظية على أداء خدمة التجميل — العوائد، المواعيد، والتقويم",
    notificationsSubtitle: "كل التنبيهات المتعلقة بحسابك ومواعيد التجميل",
    invoiceLine: "Beauty / makeup service",
    bookingNoun: "موعد تجميل",
  },
};

export const serviceWording = (category?: string | null): ServiceWording =>
  WORDING[(category ?? "hall") as ServiceCategory] ?? WORDING.hall;

/** Categories booked by the hour / multiple times a day instead of men/women sections. */
export const isHourlyCategory = (category?: string | null) =>
  category === "photography" || category === "cars" || category === "dj" || category === "beauty";
