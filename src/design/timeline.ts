// Phase 7: the plan shown in «لوحة زواجك» (front-end only; ticks are kept on the device, nothing goes to the database).
import type { Cat, Pair } from "@/design/store";

export type TaskOwner = "me" | "tklh";
export const OWNER_TAGS: Record<TaskOwner, Pair> = { me: ["عليك", "On you"], tklh: ["على تِكله", "On TKLH"] };
/** `needs`: the task shows only when the request holds that service. `before`: days before the wedding, for the group's date. */
export interface TimelineTask { id: string; who: TaskOwner; text: Pair; needs?: Cat }
export interface TimelineGroup { id: string; title: Pair; before?: number; tasks: TimelineTask[] }

export const TIMELINE: TimelineGroup[] = [
  { id: "now", title: ["بعد الطلب", "After the request"], tasks: [
    { id: "now-confirm", who: "tklh", text: ["نأكد التوفر مع القاعة والمزودين", "We confirm availability with the venue and the providers"] },
    { id: "now-review", who: "me", text: ["راجع طلبك وتأكد من التاريخ والعدد", "Review your request and check the date and the guest count"] },
    { id: "now-deposit", who: "me", text: ["ادفع العربون بعد التأكيد عشان نثبّت الحجز", "Pay the deposit after confirmation so we fix the booking"] },
  ] },
  { id: "m2", title: ["قبل الزواج بشهرين", "Two months before the wedding"], before: 60, tasks: [
    { id: "m2-coordinator", who: "tklh", text: ["منسقك يتواصل معك ويرتب أول جلسة", "Your coordinator contacts you and arranges the first session"] },
    { id: "m2-decor", who: "me", text: ["اعتمد تصوّر التنسيق والألوان", "Approve the decor concept and the colours"], needs: "decor" },
    { id: "m2-guests", who: "me", text: ["حدد قائمة الضيوف المبدئية", "Set the first guest list"] },
  ] },
  { id: "m1", title: ["قبل شهر", "One month before"], before: 30, tasks: [
    { id: "m1-count", who: "me", text: ["أكّد عدد الضيوف النهائي", "Confirm the final guest count"] },
    { id: "m1-photo", who: "tklh", text: ["نأكد مع المصورين جدول التصوير", "We confirm the shooting schedule with the photographers"], needs: "photo" },
    { id: "m1-car", who: "me", text: ["حدد لون سيارة العريس ومكان الاستلام", "Choose the colour of the groom's car and the pick-up place"], needs: "car" },
  ] },
  { id: "w2", title: ["قبل أسبوعين", "Two weeks before"], before: 14, tasks: [
    { id: "w2-dinner", who: "me", text: ["جهّز الذبايح، علينا الطبخ والتقديم", "Prepare the sheep; cooking and serving are on us"], needs: "dinner" },
    { id: "w2-schedule", who: "tklh", text: ["نرسل لك جدول يوم الزواج", "We send you the schedule of the wedding day"] },
    { id: "w2-rest", who: "me", text: ["ادفع باقي المبلغ حسب العقد", "Pay the rest of the amount as the contract says"] },
  ] },
  { id: "w1", title: ["قبل أسبوع", "One week before"], before: 7, tasks: [
    { id: "w1-visit", who: "tklh", text: ["زيارة القاعة مع المنسق", "A visit to the venue with the coordinator"], needs: "venue" },
    { id: "w1-zaffa", who: "me", text: ["وزّع جدول الزفة على أهلك", "Share the zaffa schedule with your family"] },
  ] },
  { id: "day", title: ["يوم الزواج", "The wedding day"], before: 0, tasks: [
    { id: "day-team", who: "tklh", text: ["فريق تِكله في الموقع من بدري", "The TKLH team is on site early"] },
    { id: "day-enjoy", who: "me", text: ["استمتع بزواجك، والباقي علينا", "Enjoy your wedding, the rest is on us"] },
  ] },
];

/** The order of the day. No clock times: the coordinator sets them with the customer. */
export const DAY_ORDER: { id: string; title: Pair; note: Pair; needs?: Cat }[] = [
  { id: "setup", title: ["تجهيز المكان والتنسيق", "Setting up the venue and the decor"], note: ["فريق تِكله والمنسق في الموقع قبل الضيوف", "The TKLH team and the coordinator are on site before the guests"], needs: "decor" },
  { id: "photo", title: ["وصول المصورين", "The photographers arrive"], note: ["يبدؤون بالتفاصيل قبل الاستقبال", "They start with the details before the reception"], needs: "photo" },
  { id: "reception", title: ["الاستقبال", "The reception"], note: ["استقبال الضيوف والضيافة", "Welcoming the guests and the hospitality"] },
  { id: "band", title: ["الفرقة", "The band"], note: ["العرضة والسامري في قسم الرجال", "Ardah and samri in the men's section"], needs: "band" },
  { id: "zaffa", title: ["الزفة", "The zaffa"], note: ["لحظة دخول العرسان", "The moment the couple enters"] },
  { id: "dinner", title: ["العشاء", "Dinner"], note: ["العشاء جاهز ومقدم للضيوف", "Dinner is ready and served to the guests"] },
  { id: "close", title: ["الختام", "The close"], note: ["نقفل اليوم وكل شي بمكانه", "We close the day with everything in its place"] },
];

export const PLAN_TABS = [
  ["ov", ["نظرة عامة", "Overview"]], ["tl", ["الخط الزمني", "Timeline"]], ["vd", ["مزودينك", "Your providers"]],
  ["gs", ["الضيوف", "Guests"]], ["iv", ["الفواتير", "Invoices"]], ["dy", ["يوم مناسبتك", "Your event day"]],
] as const satisfies readonly (readonly [string, Pair])[];
export type PlanTab = (typeof PLAN_TABS)[number][0];
