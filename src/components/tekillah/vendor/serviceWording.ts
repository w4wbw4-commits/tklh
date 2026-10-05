import { L } from "@/i18n/bilingual";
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
    possessive: L("قاعتك", "Your Venue"),
    overviewSubtitle: L("نظرة لحظية على أداء قاعتك — العوائد، الحجوزات، والتقويم", "A quick look at your venue's performance — Revenue, Bookings, and Calendar"),
    notificationsSubtitle: L("كل التنبيهات المتعلقة بحسابك وقاعتك", "All alerts related to your account and venue"),
    invoiceLine: "Venue booking service",
    bookingNoun: L("حجز قاعة", "Venue Booking"),
  },
  catering: {
    possessive: L("خدمة الضيافة", "Catering Service"),
    overviewSubtitle: L("نظرة لحظية على أداء خدمة الضيافة — العوائد، الطلبات، والتقويم", "A quick look at your catering service's performance — Revenue, Orders, and Calendar"),
    notificationsSubtitle: L("كل التنبيهات المتعلقة بحسابك وطلبات الضيافة", "All alerts related to your account and catering orders"),
    invoiceLine: "Catering service",
    bookingNoun: L("طلب ضيافة", "Catering Order"),
  },
  photography: {
    possessive: L("استوديوك", "Your Studio"),
    overviewSubtitle: L("نظرة لحظية على أداء الاستوديو — العوائد، الجلسات، والتقويم", "A quick look at your studio's performance — Revenue, Sessions, and Calendar"),
    notificationsSubtitle: L("كل التنبيهات المتعلقة بحسابك وجلسات التصوير", "All alerts related to your account and photo sessions"),
    invoiceLine: "Photography / videography service",
    bookingNoun: L("جلسة تصوير", "Photo Session"),
  },
  dj: {
    possessive: L("خدمة الصوت", "Sound Service"),
    overviewSubtitle: L("نظرة لحظية على أداء خدمة الصوت — العوائد، الحجوزات، والتقويم", "A quick look at your sound service's performance — Revenue, Bookings, and Calendar"),
    notificationsSubtitle: L("كل التنبيهات المتعلقة بحسابك وحجوزات الصوت", "All alerts related to your account and sound bookings"),
    invoiceLine: "DJ / sound service",
    bookingNoun: L("حجز صوت", "Sound Booking"),
  },
  decor: {
    possessive: L("خدمة التنسيق", "Coordination Service"),
    overviewSubtitle: L("نظرة لحظية على أداء خدمة التنسيق — العوائد، المشاريع، والتقويم", "A quick look at your coordination service's performance — Revenue, Projects, and Calendar"),
    notificationsSubtitle: L("كل التنبيهات المتعلقة بحسابك ومشاريع التنسيق", "All alerts related to your account and coordination projects"),
    invoiceLine: "Decoration / styling service",
    bookingNoun: L("مشروع تنسيق", "Coordination Project"),
  },
  cars: {
    possessive: L("أسطولك", "Your Fleet"),
    overviewSubtitle: L("نظرة لحظية على أداء الأسطول — العوائد، الحجوزات، والتقويم", "A quick look at your fleet's performance — Revenue, Bookings, and Calendar"),
    notificationsSubtitle: L("كل التنبيهات المتعلقة بحسابك وحجوزات السيارات", "All alerts related to your account and car bookings"),
    invoiceLine: "Vehicle rental service",
    bookingNoun: L("حجز سيارة", "Car Booking"),
  },
  beauty: {
    possessive: L("صالونك", "Your Salon"),
    overviewSubtitle: L("نظرة لحظية على أداء خدمة التجميل — العوائد، المواعيد، والتقويم", "A quick look at your beauty service's performance — Revenue, Appointments, and Calendar"),
    notificationsSubtitle: L("كل التنبيهات المتعلقة بحسابك ومواعيد التجميل", "All alerts related to your account and beauty appointments"),
    invoiceLine: "Beauty / makeup service",
    bookingNoun: L("موعد تجميل", "Beauty Appointment"),
  },
};

export const serviceWording = (category?: string | null): ServiceWording =>
  WORDING[(category ?? "hall") as ServiceCategory] ?? WORDING.hall;

/** Categories booked by the hour / multiple times a day instead of men/women sections. */
export const isHourlyCategory = (category?: string | null) =>
  category === "photography" || category === "cars" || category === "dj" || category === "beauty";
