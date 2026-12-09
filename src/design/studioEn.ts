import i18n from "@/i18n";

/**
 * English for the kosha studio screens. Display only: the design model, its saved
 * labels, the WhatsApp summary and the downloaded spec keep their Arabic text.
 * `tr` returns Arabic untouched in Arabic mode; in English it looks the text up,
 * and for built sentences (a label plus a size or a name) it swaps each known phrase.
 */
const EN: Record<string, string> = {
  // tabs and headings
  "المسرح": "Stage", "الخلفية": "Backdrop", "الكنب": "Sofa", "الورد": "Flowers", "الإضاءة": "Lighting", "الخيارات": "Options",
  "شكّلي تنسيقك": "Shape your decor", "أنتِ تختارين الألوان والترتيب، وحنا ننفذه بنفس جودة الصورة الحقيقية.": "You choose the colours and the arrangement, and we build it to the quality of the real photo.",
  "رجوع": "Back", "استوديو تصميم الكوشة": "Kosha design studio",
  "صممي كوشتك بالألوان والورد والكنب والإضاءة، وشوفي التصور مباشرة بالرسم والمعاينة ثلاثية الأبعاد.": "Design your kosha with colours, flowers, sofa and lighting, and see it at once as a drawing and a 3D preview.",
  "يؤكده المنسق": "Coordinator confirms", "· لين 3 ألوان، الأول هو الأساسي": "· up to 3 colours, the first is the main one",
  "الأساس (تنسيق حقيقي من مزودينا)": "Base (a real design from our providers)",
  "اختيار أساس ثاني يغيّر هيكل التنسيق ويحافظ على ألوانك وترتيبك.": "Choosing another base changes the structure and keeps your colours and arrangement.",
  "لأي تغيير في نوع المسرح أو مقاساته أو أرضيته.": "for any change to the stage type, size or floor.",
  "لأي قوس أو خلفية أو خامة غير الأساسية. تغيير اللون مشمول.": "for any arch, backdrop or material other than the base. A colour change is included.",
  "لشكل الكنب وخامته ومقاسه وأي قطعة ديكور إضافية. لون الكنب ومكانه مشمول.": "for the sofa shape, material and size and any extra decor piece. The sofa colour and position are included.",
  "ألوان الورد وترتيبه مشمولة. نوع الورد المحدد والمجموعات الإضافية والحجم الأكبر:": "Flower colours and arrangement are included. A specific flower type, extra groups and a larger size:",
  "الأبيض الدافئ والمحايد والمحيطية مشمولة. الإضاءة المركّزة:": "Warm white, neutral white and ambient lighting are included. Spot lighting:",
  "الورد المليان:": "Full flowers:", "ملاحظاتك للمنسق (اختياري)": "Your notes for the coordinator (optional)",
  "مثلًا: أبي أسماءنا على لوحة المدخل، أو ورد منسدل من فوق": "For example: our names on the entrance sign, or flowers hanging from above",
  "التوفر والسعر النهائي يؤكده المنسق": "The coordinator confirms availability and the final price",
  "الألوان والترتيب مشمولة بالسعر": "Colours and arrangement are included in the price",
  "تصور مبدئي — التنفيذ الفعلي يؤكده المنسق والمزود": "A first concept. The coordinator and the provider confirm the actual build",
  // fields
  "الأقواس": "Arches", "أضيفي قوس": "Add an arch", "قطع الديكور": "Decor pieces", "مجموعة ورد": "Flower group", "نوع الورد": "Flower type",
  "المكان على المسرح": "Position on the stage", "أضيفي مجموعة ورد": "Add a flower group", "نوع المسرح": "Stage type", "عرض المسرح": "Stage width",
  "عمق المسرح": "Stage depth", "ارتفاع المسرح": "Stage height", "الأرضية": "Floor", "نوع الخلفية": "Backdrop type", "لون الخلفية": "Backdrop colour",
  "خامة الخلفية": "Backdrop material", "ارتفاع الخلفية": "Backdrop height", "الشكل": "Shape", "اللون": "Colour", "المكان": "Position", "العرض": "Width",
  "الارتفاع": "Height", "شكل الكنب": "Sofa shape", "لون الكنب": "Sofa colour", "خامة التنجيد": "Upholstery", "مكان الكنب": "Sofa position",
  "عرض الكنب": "Sofa width", "التوزيع": "Layout", "الألوان": "Colours", "الكثافة": "Density", "حجم المجموعة": "Group size", "سم": "cm",
  "الحالية": "Current", "نفس السعر": "Same price", "كوشة": "Kosha", "حذف": "Delete", "قوس": "Arch", "أضيفي": "Add",
  // toolbar and preview
  "نجهّز المعاينة ثلاثية الأبعاد…": "Preparing the 3D preview…", "محدد:": "Selected:", "حدديها": "Select it", "الأساس: كوشة": "Base: kosha",
  "الصورة الحقيقية هي مرجع التنفيذ. الرسم والمعاينة للتوضيح فقط.": "The real photo is the reference for the build. The drawing and preview are for illustration only.",
  "السعر الأساسي المعروف": "Known base price", "يحدده المنسق": "Set by the coordinator", "طلبات تخصيص بانتظار التسعير (": "Custom requests awaiting a price (",
  "إلغاء": "Cancel", "احفظي تصوري": "Save my design", "طلب عرض سعر": "Request a quote", "المعاينة": "Preview", "أدوات العرض والتاريخ": "View and history tools",
  "طريقة العرض": "View mode", "زاوية الكاميرا": "Camera angle", "تراجع": "Undo", "تراجع (Ctrl+Z)": "Undo (Ctrl+Z)", "إعادة": "Redo", "إعادة (Ctrl+Shift+Z)": "Redo (Ctrl+Shift+Z)",
  "رجوع للأساس": "Back to the base", "رجوع لتنسيق الأساس": "Back to the base design", "تنزيل صورة المعاينة": "Download the preview image", "تنزيل صورة": "Download image",
  "تنزيل المواصفات": "Download the specification", "تنزيل المواصفات (نص + JSON)": "Download the specification (text + JSON)", "تحميل تصميم محفوظ": "Load a saved design",
  "تحميل تصميم (JSON)": "Load a design (JSON)", "فتح الاستوديو بملء الشاشة": "Open the studio full screen", "ملء الشاشة": "Full screen", "إلغاء التحديد": "Clear selection",
  "خيارات التصميم": "Design options", "أقسام التصميم": "Design sections", "أمامي": "Front", "مائل": "Angled", "علوي": "Top", "رسم": "Drawing", "ثلاثي الأبعاد": "3D",
  "جهازك ما يدعم العرض ثلاثي الأبعاد، نكمل بالرسم التوضيحي": "Your device does not support 3D, so we continue with the drawing",
  "تعذّر تجهيز الصورة على هذا المتصفح": "The image could not be prepared in this browser", "حمّلنا التصميم": "Design loaded", "الملف مو تصميم تكله صالح": "This file is not a valid TKLH design",
  "رجعنا لتنسيق الأساس": "Back to the base design", "تعذّر تشغيل العرض ثلاثي الأبعاد، نكمل بالرسم التوضيحي": "3D could not start, so we continue with the drawing",
  "معاينة ثلاثية الأبعاد تقريبية · الصورة الحقيقية هي المرجع": "Approximate 3D preview · the real photo is the reference", "رسم توضيحي": "Illustration",
  "اضغطي على أي قطعة لتعديلها، واسحبيها لمكان ثاني. بالكيبورد: Tab للتنقل، الأسهم للتحريك، وShift مع الأسهم للمقاس.": "Press any piece to edit it, and drag it to another place. Keyboard: Tab to move between pieces, arrows to move, and Shift with arrows to resize.",
  "اسحبي لتدوير الكاميرا، وكبّري بالعجلة أو بإصبعين. اضغطي على أي قطعة لتعديلها.": "Drag to turn the camera, and zoom with the wheel or two fingers. Press any piece to edit it.",
  "الأساس صار كوشة": "The base is now kosha", "صلّحي قبل الحفظ:": "Fix before saving:", "ر.س": "SAR", "رسم توضيحي لتصوّرك": "Illustration of your design",
  " (نسخة متماثلة)": " (mirrored copy)", " — اسحبي أو استخدمي الأسهم للتحريك": ", drag or use the arrows to move", "، Shift مع الأسهم لتغيير المقاس": ", Shift with arrows to resize",
  "المسرح — Shift مع الأسهم لتغيير المقاس": "Stage, Shift with arrows to resize", "تغيير مقاس": "Resize", "معاينة ثلاثية الأبعاد تقريبية لتصوّرك": "Approximate 3D preview of your design",
  // option names (schema)
  "مستقيم": "Straight", "دائري": "Round", "قوسين": "Double arch", "كلاسيكي": "Classic", "مودرن": "Modern", "ملكي": "Royal", "خشب": "Wood", "رخام": "Marble", "سجاد": "Carpet", "مرايا": "Mirror",
  "ستائر قماش": "Fabric curtains", "ألواح ديكور": "Decor panels", "جدار بأقواس": "Wall with arches", "تكوين هندسي": "Geometric composition", "قماش": "Fabric", "ساتان": "Satin", "معدن": "Metal",
  "قوس دائري": "Round arch", "قوس مدبّب": "Pointed arch", "حلقة قمر": "Moon ring", "بالنص": "Centre", "يسار": "Left", "يمين": "Right", "منحني": "Curved", "ملكي عالي": "High royal",
  "مخمل": "Velvet", "كتان": "Linen", "جلد": "Leather", "شموع": "Candles", "فوانيس": "Lanterns", "أحواض نباتات": "Planters", "أعمدة ورد": "Flower pedestals",
  "قدّام يمين": "Front right", "قدّام يسار": "Front left", "النص يمين": "Middle right", "النص يسار": "Middle left", "جوري": "Rose", "فاونيا": "Peony", "هيدرانجيا": "Hydrangea",
  "زهرة النفس": "Baby's breath", "تنسيق مشكّل": "Mixed arrangement", "ورا يمين": "Back right", "ورا يسار": "Back left", "على طول الخلفية": "Along the backdrop",
  "طرف المسرح يمين": "Stage edge, right", "طرف المسرح يسار": "Stage edge, left", "على طول طرف المسرح": "Along the stage edge", "على القوس": "On the arch",
  "جنب الكنب يمين": "Beside the sofa, right", "جنب الكنب يسار": "Beside the sofa, left", "ناعم": "Soft", "متوسط": "Medium", "مليان": "Full",
  "متماثل على الجهتين": "Symmetric on both sides", "غير متماثل": "Asymmetric", "أبيض دافئ": "Warm white", "أبيض محايد": "Neutral white", "إضاءة محيطية ناعمة": "Soft ambient lighting", "إضاءة مسرح مركّزة": "Stage spot lighting",
  // colours
  "أبيض": "White", "بيج": "Beige", "وردي": "Pink", "وردي فاتح": "Blush", "فوشي": "Fuchsia", "أحمر": "Red", "خوخي": "Peach", "ليلكي": "Lilac", "أزرق": "Blue", "أخضر": "Green",
  "سيج": "Sage", "ذهبي": "Gold", "أسود": "Black", "خشبي": "Wood", "رمادي": "Grey", "نود": "Nude", "زيتي": "Olive",
  // pending requests and checks
  "مقاسات المسرح:": "Stage size:", "أرضية المسرح:": "Stage floor:", "خامة الكنب:": "Sofa material:", "إزالة قوس من التنسيق الأساسي": "An arch removed from the base design",
  "إضافة": "Added", "ورد مليان": "Full flowers", "مجموعة ورد أكبر": "Larger flower group", "مجموعة ورد إضافية:": "Extra flower group:",
  "مقاسات المسرح خارج الحدود المسموحة": "The stage size is outside the allowed limits", "عرض الكنب خارج الحدود المسموحة": "The sofa width is outside the allowed limits",
  "ارتفاع الخلفية خارج الحدود المسموحة": "The backdrop height is outside the allowed limits", "مقاس القوس خارج الحدود المسموحة": "The arch size is outside the allowed limits",
  "حجم أو ألوان مجموعة الورد خارج الحدود": "The flower group size or colours are outside the limits", "الحد الأعلى": "Maximum", "أقواس": "arches", "قطع ديكور": "decor pieces", "مجموعات ورد": "flower groups",
  "يطلع برّا المسرح — كبّري المسرح أو صغّري القطعة": "goes off the stage. Make the stage bigger or the piece smaller",
  "ورد القوس يحتاج قوس — أضيفي قوس من تبويب الخلفية": "Arch flowers need an arch. Add one from the Backdrop tab",
  "القوس أعرض من الخلفية": "The arch is wider than the backdrop", "القوس أعلى من الخلفية بشكل واضح": "The arch is clearly taller than the backdrop",
  "ارتفاع القوس أقل من نصف عرضه، بيبان مضغوط": "The arch height is less than half its width and will look squashed", "متداخل مع": "overlaps",
  "متداخل مع الكنب — زيدي عمق المسرح": "overlaps the sofa. Increase the stage depth",
  "الكثافة عالية، المعاينة تعرض عدد أقل من الورد الفعلي": "The density is high, so the preview shows fewer flowers than the real design",
  "ورد": "Flowers", "ديكور": "Decor", "نسخة": "copy",
};
const KEYS = Object.keys(EN).sort((a, b) => b.length - a.length);
const HAS_AR = /[\u0600-\u06ff]/;

export function studioEnglish(text: string, fallback?: string): string {
  if (!text || !HAS_AR.test(text)) return text;
  const whole = EN[text] ?? EN[text.trim()];
  if (whole) return whole;
  let out = text;
  for (const k of KEYS) if (out.includes(k)) out = out.split(k).join(EN[k]);
  out = out.replace(/،/g, ",").replace(/\s+—\s+/g, ", ");
  return HAS_AR.test(out) && fallback !== undefined ? fallback : out;
}
/** Arabic as written; English through the studio dictionary (`fallback` when a free text, such as a provider's description, has no English). */
export const tr = (text: string, fallback?: string) => (i18n.language?.startsWith("ar") ? text : studioEnglish(text, fallback));
