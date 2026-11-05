# تِكله — المرحلة 1: سلامة قاعدة البيانات وديمومة البيانات (تدقيق وخطة فقط)

> فحص قراءة فقط تم في 5 نوفمبر 2026. لم تُنفّذ أي مهاجرة، ولم يُعدّل أو يُنشأ أي سجل، ولم يُنشر شيء.

## 1. البنية الحالية
- قاعدة بيانات واحدة (Lovable Cloud) تخدم المعاينة والموقع المنشور معاً — أي تغيير يطال الإنتاج فوراً.
- 34 جدولاً عاماً، كلها مفعّل عليها RLS. المنطق الحرج داخل القاعدة (triggers): منع الحجز المزدوج، قواعد إدراج الحجز، إصدار الفاتورة عند التأكيد، تطبيق الدفعة على الحجز والفاتورة، إلغاء الفاتورة مع الحجز.
- البيانات الفعلية صغيرة: 33 ملف تعريف، 12 مزوداً، 19 مناسبة، حجز واحد، دفعة واحدة، 6 فواتير، 0 طلبات تحويل. هذا الوقت المثالي لإضافة القيود (تكلفة وخطر منخفضان).

## 2. جرد الجداول حسب المجال
| المجال | الجداول |
|---|---|
| الهوية والأدوار | profiles, user_roles, phone_otp_challenges (خارج النطاق), terms_acceptances |
| الشركاء | vendors, vendor_applications, packages, vendor_pricing_rules, vendor_portfolio_items, vendor_availability, vendor_expenses, partner_activity_log |
| العملاء والمناسبات | events, guests, timeline_milestones, event_schedule_items, customer_leads |
| الحجز | bookings, booking_checklists, emergency_requests, incident_reports |
| المالية | payments, vendor_invoices, payout_requests, platform_settings |
| المحتوى والتقييم | reviews, review_replies, content_reports, notifications |
| الباقات والتصميم | platform_packages, package_requests (يحمل تصميم الكوشة داخل selections), decor_call_requests, planner_interest, matching_gateway_guard |

## 3. خريطة الديمومة لكل بوابة
- **العميل:** الحساب، المناسبات، الحجوزات، الضيوف، التقييمات، البلاغات ← محفوظة في القاعدة وتنجو من الخروج وتغيير الجهاز وإعادة النشر.
  - **مخزّن في المتصفح فقط:** خطة الباقة غير المرسلة (`src/lib/pendingPlan.ts`) وحالة الباقة والتصميم قبل الإرسال (`PackageContext.tsx`). تُفقد عند تغيير الجهاز حتى يرسل العميل الطلب؛ بعد الإرسال تُحفظ كاملة في `package_requests.selections` (بما فيها تصميم V2). هذا مقصود كمسودة، لكنه سيناريو فقدان بيانات يجب توضيحه للعميل.
- **الشريك:** الملف، الباقات، الأسعار، التوفر، الفواتير، المصروفات ← في القاعدة. المحلي فقط: المزود المختار (`usePartnerVendor.ts`) وطيّ القائمة — تفضيلات واجهة، لا خطر.
- **الإدارة:** كل القراءات من القاعدة؛ لا بيانات وهمية في المسارات الحرجة.
- **الملفات:** 6 مستودعات تخزين (`vendor-documents`, `iban-documents`, `incident-attachments`, `vision-refs` خاصة؛ `vendor-portfolios`, `platform-package-media` عامة). الجداول تحفظ روابط نصية فقط؛ حذف سجل لا يحذف الملف (لا خطر حذف، لكن قد تبقى ملفات يتيمة).

## 4. المشكلات المؤكدة بالأدلة
| # | الأولوية | المشكلة | الدليل |
|---|---|---|---|
| 1 | P1 | `payments` بلا أي مفتاح أجنبي (booking/vendor) | فحص القيود: 0 قيود |
| 2 | P1 | `vendor_invoices` بلا مفاتيح أجنبية؛ الفاتورة ترتبط **إما** بحجز (`booking_id`, تلقائي) **أو** بحجز يدوي في التوفر (`availability_id`, يدوي) **أو** بلا أيهما (فاتورة يدوية حرة) | المخطط + الدوال |
| 3 | P1 | سجل فاتورة يدوية ملغاة يشير إلى سجل توفر محذوف | 1 سجل (`source=manual`, `status=cancelled`) |
| 4 | P1 | لا يوجد قيد فريد يمنع فاتورتين فعّالتين لنفس الحجز (الحماية في الدالة فقط) | لا فهرس فريد على booking_id |
| 5 | P2 | `payout_requests`, `reviews.booking_id`, `emergency_requests`, `incident_reports`, `booking_checklists`, `vendor_portfolio_items`, `vendor_pricing_rules`, `vendor_expenses` بلا مفاتيح أجنبية | فحص القيود |
| 6 | P2 | منع الحجز المزدوج يعتمد على trigger فقط؛ طلبان متزامنان قد يمرّان معاً (لا قفل) | `prevent_double_booking` يعدّ ثم يُدرج |
| 7 | P2 | لا قيود CHECK على المبالغ (سالبة) في payments/invoices/payouts | المخطط |
| 8 | P3 | فهارس ناقصة: `vendor_invoices(booking_id)`, `notifications(user_id, read)` | قائمة الفهارس |
| — | معلومة | مستخدمان يملكان 6 و3 مزودين | مقصود (حسابات إدارة متعددة الفروع) — **لن** نضيف قيد تفرد |
| — | معلومة | لا يتامى ولا تكرار في: الدفعات، الحجوزات المتداخلة، التقييمات، التوفر، paid_amount مطابق لمجموع الدفعات | فحوص العدّ = 0 |

## 5. المهاجرات المقترحة (بالترتيب)
تُضاف كلها بصيغة `NOT VALID` ثم `VALIDATE` لتجنب القفل، ولا تحذف أي بيانات.

**M1 — تنظيف مرجعي غير مدمّر:** تصفير `availability_id` للفاتورة الملغاة اليتيمة فقط (تعديل بيانات عبر أداة البيانات بعد موافقتكم، لا حذف).

**M2 — مفاتيح المالية:**
```sql
ALTER TABLE payments ADD CONSTRAINT payments_booking_fk FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE RESTRICT NOT VALID;
ALTER TABLE payments ADD CONSTRAINT payments_vendor_fk FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE RESTRICT NOT VALID;
ALTER TABLE vendor_invoices ADD CONSTRAINT vi_vendor_fk FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE RESTRICT NOT VALID;
ALTER TABLE vendor_invoices ADD CONSTRAINT vi_booking_fk FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE SET NULL NOT VALID;
ALTER TABLE vendor_invoices ADD CONSTRAINT vi_avail_fk FOREIGN KEY (availability_id) REFERENCES vendor_availability(id) ON DELETE SET NULL NOT VALID;
ALTER TABLE payout_requests ADD CONSTRAINT po_vendor_fk FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE RESTRICT NOT VALID;
-- ثم VALIDATE CONSTRAINT لكل منها
CREATE UNIQUE INDEX vi_one_active_per_booking ON vendor_invoices(booking_id) WHERE booking_id IS NOT NULL AND status <> 'cancelled';
ALTER TABLE payments ADD CONSTRAINT payments_amount_pos CHECK (amount > 0) NOT VALID;
ALTER TABLE payout_requests ADD CONSTRAINT po_amount_pos CHECK (amount > 0) NOT VALID;
```
ملاحظة: `RESTRICT` يمنع حذف مزود أو حجز له سجلات مالية — حماية للسجل المحاسبي. حالياً `bookings.vendor_id ON DELETE CASCADE` يعني حذف مزود يحذف حجوزاته؛ مع M2 سيُرفض الحذف إن وُجدت دفعات (مرغوب).

**M3 — مفاتيح التشغيل:** reviews/emergency/incident/checklists ← bookings (`CASCADE` للقوائم، `RESTRICT` للبلاغات والتقييمات)؛ portfolio/pricing_rules/expenses ← vendors (`CASCADE`).

**M4 — التزامن:** إضافة `pg_advisory_xact_lock(hashtext(vendor_id||event_date))` في بداية `prevent_double_booking` لتسلسل الطلبات المتزامنة لنفس المزود والتاريخ، دون تغيير منطقه.

**M5 — فهارس:** `vendor_invoices(booking_id)`, `notifications(user_id, read, created_at desc)`.

## 6. تقييم المخاطر
| تغيير | الخطر | التخفيف |
|---|---|---|
| M1 | منخفض جداً (سجل ملغى واحد) | تسجيل القيمة القديمة قبل التعديل |
| M2/M3 | منخفض: كل الفحوص = 0 يتامى؛ خطر رفض عمليات حذف كانت تمر سابقاً | رسائل خطأ واضحة؛ لا يوجد مسار حذف مزود في الواجهة |
| M4 | منخفض: يضيف انتظاراً بالمللي ثانية | قفل على مستوى المعاملة فقط |
| M5 | ضئيل (جداول صغيرة) | — |

## 7. النسخ الاحتياطي والتراجع
- **لم أستطع التحقق من النسخ الاحتياطية** — لا أداة لدي تقرأها. المطلوب منكم قبل التنفيذ: فتح **More ← Database ← Manage ← Backups** وتأكيد وجود نسخة يومية حديثة (التوقيت UTC)، ثم أخذ **تصدير يدوي** من Settings ← Export data.
- الاستعادة من النسخة اليومية دائمة وتفقد ما بعدها؛ لذا التراجع المفضّل هو مهاجرة عكسية لكل خطوة:
  `ALTER TABLE ... DROP CONSTRAINT ...; DROP INDEX ...;` واستعادة نص الدالة السابق لـ M4 (محفوظ حرفياً قبل التعديل).
- لا يوجد حذف بيانات في أي خطوة، فالتراجع لا يفقد شيئاً.

## 8. خطة الاختبار (بدون سجلات إنتاجية)
- اختبارات SQL على قاعدة PostgreSQL معزولة محلية بنفس المخطط: إدراج دفعة لحجز غير موجود ← مرفوض؛ فاتورتان فعّالتان لنفس الحجز ← مرفوض؛ حذف حجز له دفعة ← مرفوض؛ طلبا حجز متزامنان لنفس المزود/التاريخ ← ينجح واحد فقط.
- بعد التطبيق: فحوص قراءة فقط تعيد استعلامات اليتامى والتكرار (يجب = 0)، والتأكد من `convalidated = true` لكل القيود.
- تشغيل اختبارات المشروع الحالية وفحص الصفحات الحرجة (الحجز، الفواتير، المالية) في المعاينة.

## 9. ترتيب التنفيذ
1. تأكيدكم للنسخة الاحتياطية + التصدير.
2. اختبار المهاجرات على قاعدة معزولة.
3. M1 ← M2 ← M3 ← M5 ← M4 (كل واحدة منفصلة، مع فحص بعدها).
4. فحوص القبول. لا نشر للواجهة مطلوب (التغييرات قاعدة فقط).

## 10. معايير قبول المرحلة 1
- كل علاقات المالية والتشغيل مُعرّفة بمفاتيح أجنبية مُتحقق منها.
- صفر سجلات يتيمة أو فواتير مكررة لنفس الحجز.
- الحجز المتزامن لا ينتج تعارضاً.
- لا تغيير في المصادقة/OTP أو الإعدادات، ولا فقدان أي سجل.
- توثيق مسودات المتصفح (خطة الباقة) كقرار مقصود أو إدراجها لمرحلة لاحقة.
