// R5 «خطّط واحجز»: display texts and switches for the planner (texts and layout only; no price lives here).
import type { Pair } from "@/design/store";
import type { EventTypeKey } from "@/components/tekillah/wizard/journeyData";

/** Choices confirmed by Omar in the R5 chat. */
export const PLANNER = {
  /** «أبني اختياراتي بنفسي»: shown as «قريبًا» and disabled while false; the working path stays in the code. */
  selfPathOpen: true,
  /** Omar approved 0–1,000, step 10. The existing counter keeps its 5,000 maximum. */
  guestSlider: { max: 1000, step: 10 } as null | { max: number; step: number },
};

/** Rule 4: «زواجك» for weddings, «مناسبتك» for every other occasion; never «ليلتك». */
export const yours = (type: EventTypeKey | ""): Pair => (type === "wedding" ? ["زواجك", "your wedding"] : ["مناسبتك", "your event"]);

export const PT = {
  kick: ["خطّط واحجز", "Plan and book"] as Pair,
  lead: ["اختر تفاصيلك، ونرتّب لك باقة كاملة بسعر واضح، وتقدر تعدّل فيها كل شي.", "Choose your details and we arrange a full package with a clear price. You can change anything in it."] as Pair,
  stepsNav: ["خطوات التخطيط", "Planning steps"] as Pair,
  backTo: ["رجوع إلى {x}", "Back to {x}"] as Pair,
  steps: [["تفاصيل المناسبة", "Event details"], ["اختيار الخدمات", "Services"], ["ارسم رؤيتك", "Your vision"], ["باقتك", "Your package"]] as Pair[],
  prev: ["السابق", "Back"] as Pair, next: ["التالي", "Next"] as Pair, arrange: ["رتّب لي باقتي", "Arrange my package"] as Pair,
  required: ["المطلوب: ", "Required: "] as Pair, backEdit: ["رجوع للتعديل", "Back to edit"] as Pair,

  s1: ["تفاصيل مناسبتك", "Your event details"] as Pair,
  s1Sub: ["نبدأ بالأساس: وش المناسبة، ومتى، ووين، وكم ضيف.", "We start with the basics: what, when, where and how many guests."] as Pair,
  type: ["نوع المناسبة", "Event type"] as Pair,
  customPh: ["اكتب وش مناسبتك، مثلًا: حفل تقاعد الوالد", "Write your event, for example: a retirement party"] as Pair,
  orPick: ["أو اختر:", "Or pick:"] as Pair,
  from: ["من", "From"] as Pair, to: ["إلى", "To"] as Pair,
  flexT: ["محتار في التاريخ؟", "Not sure about the date?"] as Pair,
  // the site's own sentence: the model's wording here is not allowed by rule 4
  flexD: ["نبحث لك عن افضل الاسعار في الأيام القريبة من تاريخك.", "We look for the best prices on the days near your date."] as Pair,
  flexOn: ["تمام! بنعرض لك خيارات قبل وبعد تاريخك بأسعارها، وتختار اللي يريحك.", "Done. We will show you options before and after your date with their prices, and you choose."] as Pair,
  city: ["المدينة", "City"] as Pair, cityPh: ["اختر مدينتك", "Choose your city"] as Pair, soon: ["قريبًا", "Soon"] as Pair,
  guests: ["عدد الضيوف", "Guests"] as Pair, men: ["الرجال", "Men"] as Pair, women: ["النساء", "Women"] as Pair, all: ["الضيوف", "Guests"] as Pair,
  total: ["المجموع {n} ضيف", "Total {n} guests"] as Pair, guestsHint: ["حرّك الشريط أو اختر بسرعة", "Move the bar or pick quickly"] as Pair, quick: ["خيارات سريعة", "Quick choices"] as Pair,
  less: ["أقل", "Fewer"] as Pair, more: ["أكثر", "More"] as Pair, countOf: ["عدد {x}", "Number of {x}"] as Pair, slide: ["حرّك لتحديد عدد {x}", "Slide to set the number of {x}"] as Pair,
  noSplit: ["ما تحدد التوزيع بعد؟ أدخل عدد الضيوف الإجمالي فقط", "Not sure about the split? Enter the total guest count only"] as Pair,
  split: ["تعرف التوزيع؟ أدخل عدد الرجال والنساء", "Know the split? Enter men and women"] as Pair,
  budget: ["ميزانيتك المتوقعة", "Your expected budget"] as Pair, optional: ["اختياري", "Optional"] as Pair,
  exact: ["رقم محدد", "An exact number"] as Pair, budgetAria: ["ميزانيتك بالريال", "Your budget in riyals"] as Pair, backBands: ["رجوع للخيارات", "Back to the options"] as Pair,
  budgetNote: ["نرتّب لك باقة على قدها، ونقولك بوضوح إذا شي ما يدخل فيها.", "We arrange a package to fit it, and tell you clearly if something does not fit."] as Pair,

  s2: ["وش تحتاج لمناسبتك؟", "What do you need for your event?"] as Pair,
  s2Sub: ["اختر الخدمات اللي تبيها، وحنا نكمل الباقي.", "Pick the services you want and we handle the rest."] as Pair,
  picked: ["اخترت {n} من {m} خدمات", "You picked {n} of {m} services"] as Pair,
  // R9: the model's step 2 extras (equipment note, «الأهم», «خدمة أخرى») and the result's extra requests
  equipOnly: ["المعدات فقط", "Equipment only"] as Pair, keySvc: ["الأهم", "Key"] as Pair,
  otherSvc: ["خدمة أخرى", "Another service"] as Pair, otherSvcS: ["اكتب تصوّرك", "Describe it"] as Pair, otherQ: ["وش الخدمة اللي في بالك؟", "Which service do you have in mind?"] as Pair,
  otherPh: ["اكتبها بكلامك وتصوّرك لها، مثلًا: ركن حلويات بطابع نجدي، أو تصوير درون للزفة…", "Write it in your own words, for example: a Najdi-style sweets corner, or drone filming for the zaffa…"] as Pair,
  otherNote: ["منسق تكله يقرأ طلبك، ويسعّره لك ويضيفه لباقتك بعد موافقتك.", "A Tklh coordinator reads your request, prices it and adds it to your package after you agree."] as Pair,
  extraLead: ["طلبات إضافية:", "Extra requests:"] as Pair, extraTail: ["يسعّرها لك منسق تكله ويضيفها لباقتك بعد التأكيد.", "A Tklh coordinator prices them and adds them to your package after confirmation."] as Pair,
  otherIs: ["خدمة أخرى: {x}", "Another service: {x}"] as Pair,
  budgetFact: ["ميزانية {n}", "Budget {n}"] as Pair,
  perGuest: ["{n} للضيف · العربون {d} بعد التأكيد", "{n} per guest · Deposit {d} after confirmation"] as Pair,
  fit: ["خلّها ضمن ميزانيتي", "Fit it to my budget"] as Pair, fitOk: ["صارت ضمن ميزانيتك", "It is now within your budget"] as Pair,
  fitNear: ["قرّبناها قد ما نقدر بدون ما نخرب ذوقك", "We brought it as close as we could without spoiling your taste"] as Pair,

  s3: ["اكتب رؤيتك", "Write your vision"] as Pair,
  s3Sub: ["بكلامك العادي، مثل ما تحكيها لأحد قريب منك. محرك تكله يقرأها ويرتّب لك باقة تشبهها.", "In your own words, the way you would tell someone close. The Tklh engine reads it and arranges a package like it."] as Pair,
  team: ["فريق تكله يختار لي الأنسب", "Let the Tklh team choose"] as Pair, teamD: ["اكتب لنا رؤيتك، وحنا نجهزها لك.", "Describe your vision and we prepare it."] as Pair,
  self: ["أبني اختياراتي بنفسي", "I'll build it myself"] as Pair, selfD: ["تختار مزودينك بنفسك، ونشتغل معك خطوة بخطوة.", "Pick your own providers, step by step."] as Pair,
  letter: ["رسالتك لنا", "Your note to us"] as Pair, tell: ["احكِ لنا عن {x}", "Tell us about {x}"] as Pair,
  tellD: ["اكتبها مثل ما تحكيها لأحد قريب منك: الأجواء، الألوان، الضيوف، وأي تفصيل يهمك.", "Write it the way you would tell someone close: the mood, the colours, the guests and any detail you care about."] as Pair,
  ideas: ["أفكار تساعدك تبدأ:", "Ideas to get you started:"] as Pair,
  reads: ["محرك تكله يقرأ كلامك", "The Tklh engine reads your words"] as Pair,
  readsD: ["ويرتّب لك باقة تشبهه. كل ما وضّحت أكثر، طلعت أقرب لك.", "and arranges a package like them. The clearer you are, the closer it gets."] as Pair,
  moreT: ["أبي أوضّح أكثر", "I want to add more"] as Pair,
  moreD: ["صور وروابط من اللي عجبك، وخيارات جاهزة للمكان والعشاء والتصوير والأجواء", "Photos and links you liked, and ready options for the venue, dinner, photography and mood"] as Pair,
  help: ["خيارات ممكن تساعدك", "Options that might help"] as Pair,

  card: ["بطاقة {x}", "The card of {x}"] as Pair, cardShort: ["بطاقتك", "Your card"] as Pair, event: ["مناسبتك", "Your event"] as Pair,
  cardOn: ["تتعبّى معك وأنت تختار", "It fills in as you choose"] as Pair, cardOff: ["اختر نوع المناسبة وتبدأ البطاقة تتعبّى", "Choose the event type and the card starts to fill in"] as Pair,
  fDate: ["التاريخ", "Date"] as Pair, fGuests: ["الضيوف", "Guests"] as Pair, fBudget: ["الميزانية", "Budget"] as Pair, fServices: ["الخدمات", "Services"] as Pair,
  nGuests: ["{n} ضيف", "{n} guests"] as Pair, menWomen: ["{m} رجال و{w} نساء", "{m} men and {w} women"] as Pair,
  done: ["اكتملت {n} من {m} تفاصيل", "{n} of {m} details done"] as Pair, ready: ["بطاقتك جاهزة، نرتّب لك باقتك", "Your card is ready. We arrange your package"] as Pair,

  // R8: the latest model (planner-final.js). «ليلتك» stays «زواجك / مناسبتك»; «خلال 24 ساعة» is left out of the coordinator card (not quoted by the owner).
  dAsk: ["كيف تبي تنسيقك؟", "How do you want your decor?"] as Pair, dAskHint: ["تقدر تغيّر رأيك بعدين", "You can change your mind later"] as Pair,
  dPick: ["اختاره من تصاميمنا وصمّمه 3D", "Choose from our designs and shape it in 3D"] as Pair, dPickTag: ["الأسهل", "Easiest"] as Pair,
  dPickD: ["هذا شكل التصوّر: تغيّر لون الورد وكميته والإضاءة، وتشوفه من كل زاوية في صفحة باقتك", "This is how the preview looks: change the flower colour, amount and lighting, and see it from every angle on your package page"] as Pair,
  dPickAlt: ["نموذج من التصوّر 3D لكوشة بورد وردي", "A sample 3D preview of a kosha with pink flowers"] as Pair,
  dTry: ["جرّبه الحين", "Try it now"] as Pair, dSaved: ["تنسيقك محفوظ", "Your decor is saved"] as Pair, dEdit: ["عدّله", "Edit it"] as Pair,
  dCoord: ["منسقنا يصممه معك", "Our coordinator designs it with you"] as Pair, dCoordD: ["اترك رقمك ويتصل عليك منسق تِكله، يسمع تصورك ويبنيه معك", "Leave your number and a Tklh coordinator calls you, hears your idea and builds it with you"] as Pair,
  dCoordB: ["منسق تِكله", "Tklh coordinator"] as Pair, dCoordS: ["مكالمة مجانية", "Free call"] as Pair, dCall: ["أكّد واتصلوا فيني", "Confirm and call me"] as Pair,
  dOk: ["تم، وصلنا طلبك", "Done, we got your request"] as Pair, dOkD: ["منسقنا بيتواصل معك", "Our coordinator will contact you"] as Pair, dOkEn: ["", "at your selected time"] as Pair,
  dRef: ["عندي تصوّر جاهز", "I have a ready idea"] as Pair, dRefD: ["ارفع صور أو روابط من اللي عجبك تحت، ونبني تنسيقك عليها", "Add photos or links you liked below, and we build your decor on them"] as Pair,
  edit: ["غيّر أو شوف التفاصيل", "Change or see the details"] as Pair, close: ["إغلاق", "Close"] as Pair, none: ["بدون", "None"] as Pair,
  pieceMore: ["+ {n} قطعة ثانية", "+ {n} more piece"] as Pair, piecesMore: ["+ {n} قطع ثانية", "+ {n} more pieces"] as Pair,
  lookPick: ["اختر طابع {x}", "Choose the style of {x}"] as Pair, lookEdit: ["غيّر الطابع أو الألوان", "Change the style or colours"] as Pair, lookCall: ["كلّم منسقنا", "Talk to our coordinator"] as Pair,
  lookDefault: ["تنسيق باقتك", "Your package decor"] as Pair, lookDefaultD: ["الكوشة ومدخل الاستقبال وطاولة الاستقبال", "The kosha, reception entrance and reception table"] as Pair,
  pieces: ["كل قطعة بالتفصيل", "Every piece in detail"] as Pair, allDetails: ["كل التفاصيل والصور", "All details and photos"] as Pair, addons: ["الإضافات والكميات", "Add-ons and quantities"] as Pair,

  // R7: per-occasion wording
  totalU: ["المجموع {n} {u}", "Total {n} {u}"] as Pair, nU: ["{n} {u}", "{n} {u}"] as Pair, many: ["(تقدر تختار أكثر من وحدة)", "(you can pick more than one)"] as Pair,
  fDetails: ["التفاصيل", "Details"] as Pair, days: ["أيام الأسبوع", "Weekdays"] as Pair,
  tables: ["{n} طاولة", "{n} tables"] as Pair, round: ["طاولات دائرية", "round tables"] as Pair, tableOne: ["كل طاولة 10 ضيوف", "each table 10 guests"] as Pair, tableMany: ["كل طاولة ≈ {n} ضيوف", "each table ≈ {n} guests"] as Pair,
  seatOneP: ["كل مقعد شخص", "one seat per person"] as Pair, seatManyP: ["كل مقعد ≈ {n} شخص", "each seat ≈ {n} people"] as Pair,
  pending: ["السعر بعد التأكيد", "Price after confirmation"] as Pair, quote: ["منسقنا يرسل لك السعر خلال 24 ساعة", "Our coordinator sends you the price within 24 hours"] as Pair,
  needOne: ["اختر خدمة وحدة على الأقل.", "Pick at least one service."] as Pair, got: ["وصلتنا باقتك يا {x}", "We received your package, {x}"] as Pair,
  name: ["الاسم", "Name"] as Pair, phone: ["الجوال", "Phone"] as Pair, send: ["إرسال طلب الباقة", "Send package request"] as Pair,
  errName: ["اكتب اسمك الكامل", "Enter your full name"] as Pair, errPhone: ["أدخل رقم جوال صحيح بصيغة 05XXXXXXXX", "Enter a valid phone number in the format 05XXXXXXXX"] as Pair,
  errSave: ["تعذّر حفظ الطلب. حاول مرة ثانية أو تواصل مع المنسق.", "Could not save the request. Try again or contact the coordinator."] as Pair,
  errRate: ["سجّلنا طلبك مسبقًا، تواصل معنا مباشرة على الواتساب.", "We already have your request. Reach us directly on WhatsApp."] as Pair,
  waAsk: ["استفسار من «خطّط واحجز»", "A question from Plan and book"] as Pair, waDate: ["التاريخ", "Date"] as Pair, waSvc: ["الخدمات", "Services"] as Pair,
  menHall: ["قاعة الرجال", "Men's hall"] as Pair, womenHall: ["قاعة النساء", "Women's hall"] as Pair,
  seats: ["{n} مقعد", "{n} seats"] as Pair, seatOne: ["كل مقعد ضيف", "one seat per guest"] as Pair, seatMany: ["كل مقعد ≈ {n} ضيوف", "each seat ≈ {n} guests"] as Pair,
  majlis: ["مجالس دايرة على جدران القاعة", "majlis seating along the walls"] as Pair, rowsKosha: ["صفوف كراسي مقابل الكوشة", "rows of chairs facing the kosha"] as Pair, rowsStage: ["صفوف مقاعد مقابل المنصة", "rows of seats facing the stage"] as Pair,
  tagSadr: ["الصدر", "Head seat"] as Pair, tagKosha: ["الكوشة", "Kosha"] as Pair, tagStage: ["المنصة", "Stage"] as Pair,
  hallNote: ["توزيع تقريبي لعدد ضيوفك، والتوزيع النهائي يتفق عليه منسقنا مع قاعتك.", "An approximate layout for your guest count. The final layout is agreed between our coordinator and your venue."] as Pair,

  rKick: ["باقتك من تكله", "Your package from Tklh"] as Pair, rTitle: ["رتّبنا لك {x}", "We arranged {x}"] as Pair,
  builtOn: ["بنيناها على:", "Built on:"] as Pair, drop: ["إزالة {x}", "Remove {x}"] as Pair,
  place: ["المكان", "The venue"] as Pair, placeD: ["المكان يحدد سعر {x}. اختر غيره وشوف الإجمالي يتغيّر.", "The venue sets the price of {x}. Pick another and watch the total change."] as Pair,
  ours: ["اخترناه لك", "Our pick"] as Pair, mine: ["اختيارك", "Your pick"] as Pair, upTo: ["حتى {n} ضيف", "up to {n} guests"] as Pair,
  lower: ["أقل بـ {n}", "{n} less"] as Pair, same: ["نفس السعر", "Same price"] as Pair, noFit: ["ما تناسب العدد أو التاريخ", "Does not fit the count or the date"] as Pair,
  ifMove: ["لو خليتها", "If you move it to"] as Pair, save: ["توفر", "you save"] as Pair, move: ["انقلها", "Move it"] as Pair,
  services: ["خدماتك", "Your services"] as Pair, servicesD: ["اخترنا لك الأنسب لتصوّرك. افتح أي خدمة وغيّر، وفرق السعر قدامك.", "We picked what fits your vision. Open any service and change it; the price difference is right there."] as Pair,
  pickOptions: ["اختر خيارات الخدمة", "Choose the service options"] as Pair, inPackage: ["داخل الباقة", "In the package"] as Pair,
  add: ["تبي تضيف؟", "Want to add?"] as Pair,
  sumKick: ["إجمالي {x}", "The total of {x}"] as Pair, deposit: ["العربون {n} بعد التأكيد", "Deposit {n} after confirmation"] as Pair,
  inBudget: ["ضمن ميزانيتك ({n})", "Within your budget ({n})"] as Pair, overBudget: ["أعلى من ميزانيتك بـ {n}", "{n} above your budget"] as Pair,
  pickHall: ["اختر قاعة", "Pick a venue"] as Pair, noHall: ["بدون قاعة", "No venue"] as Pair,
  confirm: ["ثبّت باقتك", "Confirm your package"] as Pair, askWa: ["اسأل منسق تكله على الواتساب", "Ask a Tklh coordinator on WhatsApp"] as Pair,
  otherTier: ["تبيها بمستوى ثاني؟", "Want another level?"] as Pair, tiers: ["مستويات الباقات", "Package levels"] as Pair,
  // the site's existing calm line (kept word for word)
  calm: ["الأسعار مبدئية. نأكد التوفر مع القاعة والمزودين خلال 24 ساعة، وما يندفع العربون إلا بعد التأكيد.", "Prices are preliminary. We confirm availability with the venue and providers within 24 hours, and the deposit is paid only after confirmation."] as Pair,
  prelim: ["الإجمالي المبدئي", "Preliminary total"] as Pair, whyHall: ["اختر قاعتك عشان نثبت السعر.", "Pick your venue so we can fix the price."] as Pair,
};

/** The date question per occasion. */
export const DATE_COPY: Record<EventTypeKey, [Pair, Pair]> = {
  wedding: [["متى زواجك؟", "When is your wedding?"], ["اختر تاريخ زواجك", "Choose your wedding date"]],
  engagement: [["متى ملكتكم؟", "When is your engagement?"], ["اختر تاريخ ملكتك", "Choose your engagement date"]],
  malka: [["متى ملكتكم؟", "When is your engagement?"], ["اختر تاريخ ملكتك", "Choose your engagement date"]],
  conference: [["متى فعاليتكم؟", "When is your event?"], ["اختر يوم البداية", "Choose the first day"]],
  birthday: [["متى الاحتفال؟", "When is the party?"], ["اختر يوم الاحتفال", "Choose the party day"]],
  newborn: [["متى نستقبل المولود؟", "When is the newborn reception?"], ["اختر يوم الاستقبال", "Choose the reception day"]],
  graduation: [["متى حفل التخرج؟", "When is the graduation party?"], ["اختر يوم الحفل", "Choose the party day"]],
  other: [["متى مناسبتك؟", "When is your event?"], ["اختر يوم مناسبتك", "Choose your event day"]],
};

/** Quick names offered under «أخرى». */
export const CUSTOM_IDEAS: Pair[] = [["عزيمة عائلية", "Family dinner"], ["حفل تقاعد", "Retirement party"], ["حفلة نجاح", "Success party"], ["ذكرى زواج", "Anniversary"], ["استقبال ضيوف", "Guest reception"], ["حفل عيد", "Eid party"]];

/** «أفكار تساعدك تبدأ»: a tap adds the Arabic or English phrase to the vision text. */
const W: Pair[] = [["كوشة بيضاء بورد جوري", "White kosha with roses"], ["بوفيه مندي ومشويات", "Mandi and grills buffet"], ["مصوّرة من التجهيز للزفة", "A photographer from the preparation to the zaffa"], ["زفة بممر مضيء", "Zaffa on a lit aisle"], ["ركن قهوة سعودية وتمر", "Saudi coffee and dates corner"], ["توزيعات باسم العرسان", "Giveaways with the couple's names"]];
export const IDEAS: Record<EventTypeKey, Pair[]> = {
  wedding: W,
  engagement: [["ركن ورد أبيض واسمكم", "White flower corner with your names"], ["قهوة وتمر وحلا", "Coffee, dates and sweets"], ["عشاء خفيف بوفيه", "A light buffet dinner"], ["مصوّرة لحظة التوقيع", "A photographer for the signing moment"], ["توزيعات بسيطة للضيوف", "Simple giveaways for guests"]],
  malka: [["ركن ورد أبيض واسمكم", "White flower corner with your names"], ["قهوة وتمر وحلا", "Coffee, dates and sweets"], ["عشاء خفيف بوفيه", "A light buffet dinner"], ["مصوّرة لحظة التوقيع", "A photographer for the signing moment"], ["توزيعات بسيطة للضيوف", "Simple giveaways for guests"]],
  conference: [["مسرح بشاشة LED", "A stage with an LED screen"], ["بوث استقبال بهويتنا", "A branded reception booth"], ["ركن قهوة طول اليوم", "An all-day coffee corner"], ["تصوير فوتو وفيديو للجلسات", "Photo and video of the sessions"], ["فاليه عند المدخل", "Valet at the entrance"]],
  birthday: [["ثيم وردي وذهبي", "A pink and gold theme"], ["قوس بالونات بالمدخل", "A balloon arch at the entrance"], ["كيكة طابقين", "A two-tier cake"], ["منشط ألعاب للأطفال", "A games host for the children"], ["ركن تصوير", "A photo corner"]],
  newborn: [["ديكور أبيض وأزرق فاتح", "White and light blue decor"], ["ركن حلا وقهوة", "A sweets and coffee corner"], ["توزيعات باسم المولود", "Giveaways with the baby's name"], ["بالونات بالمدخل", "Balloons at the entrance"]],
  graduation: [["خلفية باسم الخريج وسنته", "A backdrop with the graduate's name and year"], ["كيكة على شكل قبعة تخرج", "A graduation cap cake"], ["عشاء بوفيه", "A buffet dinner"], ["ركن تصوير", "A photo corner"]],
  other: [["جلسات أرضية", "Floor seating"], ["إضاءة خافتة", "Soft lighting"], ["عشاء ذبايح", "A lamb feast dinner"], ["فيديو قصير للمناسبة", "A short video of the event"], ["ركن قهوة سعودية", "A Saudi coffee corner"]],
};

/** The site's own budget bands (journeyData.BUDGET_BANDS) and the ceiling each one gives the engine's budget check. */
export const BAND_CEILING: Record<string, number | null> = { under_50: 50000, "50_75": 75000, "75_100": 100000, "100_150": 150000, over_150: null };

/** English names for the package services (the Arabic ones stay in `SERVICE_NAMES`). */
export const SVC_EN: Record<string, string> = { hall: "Venue", decor: "Styling and decor", dinner: "Dinner", hosp: "Hospitality", photo: "Photography", band: "Band", sound: "Audio", cars: "Cars" };
/** English names for the package levels (the Arabic ones stay in `TIER_NAMES`). */
export const TIER_EN: Record<string, string> = { basic: "Package 1", tklh: "Package 2", premium: "Package 3" };

/** The piece names inside a service, as the model words them (SLOT_T); the venue and the car are the site's own. */
export const SLOT_T: Record<string, Pair> = {
  hall: ["القاعة", "Venue"], entrance: ["المدخل", "Entrance"], table: ["طاولة الاستقبال", "Reception table"], kosha: ["الكوشة", "Kosha"], terrace: ["تعليقة السقف والممر", "Ceiling and aisle piece"],
  dinner: ["العشاء", "Dinner"], photoM: ["تصوير الرجال", "Men's photography"], photoW: ["تصوير النساء", "Women's photography"], band: ["الفرقة", "Band"], dj: ["معدات الصوت", "Audio equipment"], vip: ["طاولات VIP", "VIP tables"], car: ["السيارة", "Car"],
};
