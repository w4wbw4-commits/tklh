/** Texts of the occasion pages (/weddings, /events, /conferences) as [Arabic, English].
 *  The Arabic is the site's existing wording, kept word for word; the English mirrors it. */
export type Pair = [string, string];
export interface OccasionText { kicker: string; title: Pair; lead: Pair; listTitle: Pair; items: Pair[]; whyTitle: Pair; why: Pair; cta: Pair }
export type OccasionKey = "weddings" | "events" | "conferences";

export const OCCASION_PAGES = {
  "weddings": {
    "kicker": "TKLH · WEDDINGS",
    "title": [
      "تنسيق زواج وأعراس بالسعودية",
      "Wedding planning in Saudi Arabia"
    ],
    "lead": [
      "تكله — المنصة السعودية الأولى لتنسيق حفلات الزواج والأعراس. اختر القاعة، الكوشة، الضيافة، التصوير، والمنسق المعتمد بضغطة واحدة في الرياض وجدة والدمام.",
      "TKLH, the first Saudi platform for planning weddings. Pick the hall, kosha, hospitality, photography and a certified planner in one click in Riyadh, Jeddah and Dammam."
    ],
    "listTitle": [
      "خدمات تنسيق الزواج عبر تكله",
      "Wedding planning services on TKLH"
    ],
    "items": [
      [
        "تصميم وتركيب كوش الزواج بأحدث الموديلات.",
        "Design and installation of wedding koshas in the latest styles."
      ],
      [
        "حجز قاعات الأفراح المعتمدة في كل المدن السعودية.",
        "Booking certified wedding halls in every Saudi city."
      ],
      [
        "ضيافة وقهوجية وضيافة عربية فاخرة.",
        "Hospitality, coffee servers and fine Arabic hospitality."
      ],
      [
        "تصوير فوتوغرافي وفيديو احترافي للأعراس.",
        "Professional wedding photography and video."
      ],
      [
        "تنسيق دعوات إلكترونية وبطاقات مطبوعة.",
        "Digital invitations and printed cards."
      ]
    ],
    "whyTitle": [
      "لماذا منسق زواج من تكله؟",
      "Why a wedding planner from TKLH?"
    ],
    "why": [
      "كل منسقي الحفلات في تكله موثّقون، الأسعار شفافة، والمدفوعات محفوظة في حساب ضمان حتى إتمام الحفل بنجاح.",
      "Every planner on TKLH is verified, prices are transparent, and payments are held in an escrow account until the event is completed successfully."
    ],
    "cta": [
      "ابدأ تنسيق حفل زواجك الآن",
      "Start planning your wedding now"
    ]
  },
  "events": {
    "kicker": "TKLH · EVENTS",
    "title": [
      "تنسيق حفلات ومناسبات بالسعودية",
      "Party and event planning in Saudi Arabia"
    ],
    "lead": [
      "من حفلات التخرج وأعياد الميلاد إلى الفعاليات المؤسسية واستقبال المواليد — تكله يجمع لك أفضل منسقي الحفلات في الرياض وجدة والدمام في مكان واحد.",
      "From graduation parties and birthdays to corporate events and baby welcomes, TKLH brings the best event planners in Riyadh, Jeddah and Dammam together in one place."
    ],
    "listTitle": [
      "ما الذي يقدمه منسقو تكله؟",
      "What do TKLH planners offer?"
    ],
    "items": [
      [
        "تخطيط كامل للمناسبة من الفكرة حتى التنفيذ.",
        "Full planning of the occasion from idea to delivery."
      ],
      [
        "تنسيق الديكور، الإضاءة، والصوتيات.",
        "Decor, lighting and sound."
      ],
      [
        "تنسيق الضيافة والبوفيهات والكيك.",
        "Hospitality, buffets and cake."
      ],
      [
        "تصوير وتغطية كاملة للمناسبة.",
        "Photography and full coverage of the occasion."
      ],
      [
        "إدارة الدعوات والاستقبال والبروتوكول.",
        "Invitations, reception and protocol management."
      ]
    ],
    "whyTitle": [
      "احجز منسق حفلتك بضغطة واحدة",
      "Book your event planner in one click"
    ],
    "why": [
      "قارن الأسعار، اطلع على التقييمات، واحجز المنسق الأنسب لمناسبتك — كل ذلك بأمان عبر حساب الضمان.",
      "Compare prices, read the reviews and book the planner that suits your occasion, all safely through the escrow account."
    ],
    "cta": [
      "ابدأ تنسيق حفلتك الآن",
      "Start planning your event now"
    ]
  },
  "conferences": {
    "kicker": "TKLH · CONFERENCES",
    "title": [
      "إدارة وتنسيق مؤتمرات بالسعودية",
      "Conference management and planning in Saudi Arabia"
    ],
    "lead": [
      "تكله شريكك الموثوق لإدارة وتنسيق المؤتمرات الكبرى وورش العمل والفعاليات المؤسسية في الرياض وجدة والدمام والمدن الرئيسية بالمملكة.",
      "TKLH is your trusted partner for managing and planning major conferences, workshops and corporate events in Riyadh, Jeddah, Dammam and the main cities of the Kingdom."
    ],
    "listTitle": [
      "خدمات إدارة المؤتمرات",
      "Conference management services"
    ],
    "items": [
      [
        "تخطيط شامل للمؤتمر وإدارة جدول الجلسات.",
        "Full conference planning and session schedule management."
      ],
      [
        "تسجيل الحضور وإدارة الدعوات والشارات.",
        "Attendee registration, invitations and badges."
      ],
      [
        "أنظمة صوت وإضاءة وعرض احترافية.",
        "Professional sound, lighting and display systems."
      ],
      [
        "بث مباشر وترجمة فورية.",
        "Live streaming and simultaneous interpretation."
      ],
      [
        "ضيافة المؤتمرات وكوفي بريك.",
        "Conference hospitality and coffee breaks."
      ],
      [
        "تصوير وتغطية إعلامية كاملة.",
        "Photography and full media coverage."
      ]
    ],
    "whyTitle": [
      "لماذا تكله لتنسيق مؤتمرك؟",
      "Why TKLH for your conference?"
    ],
    "why": [
      "منسقو مؤتمرات معتمدون، عقود واضحة، ودفعات محفوظة في حساب ضمان — لتركّز فقط على نجاح فعاليتك.",
      "Certified conference planners, clear contracts and payments held in an escrow account, so you can focus only on the success of your event."
    ],
    "cta": [
      "اطلب عرض إدارة مؤتمر",
      "Request a conference management quote"
    ]
  }
} as unknown as Record<OccasionKey, OccasionText>;
