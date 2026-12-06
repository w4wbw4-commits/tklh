import { supabase } from "@/integrations/supabase/client";
import { V2 } from "./tklhCatalog.v2";

export type DecorKind = "kosha" | "entrance" | "table" | "terrace" | "vip";
export interface DecorItem { id: string; kind: DecorKind; code: string; desc: string; colors: string[]; tags: string[]; pal: number[]; img: string; price: number; solo?: number; cls?: "A" | "B" | "C"; featured?: boolean; type?: string }
export interface Venue { id: string; name: string; type: string; area: string; capMen: number; capWomen: number; price: Record<"mid" | "we" | "fri", number | null>; mode: string; photos: string[]; tempPhotos: boolean; solo?: Record<"mid" | "we" | "fri", number | null>; active?: boolean; photosPending?: boolean }
export interface Catalog { bucket: string; palKeys: string[]; decor: DecorItem[]; venues: Venue[] }

// The literal below keeps images, colours and tags. Display prices come from tklhCatalog.v2 (applied at the end of this file).

export const CATALOG: Catalog = {
  "bucket": "platform-package-media",
  "palKeys": [
    "white",
    "gray",
    "black",
    "beige",
    "brown",
    "pink",
    "red",
    "orange",
    "yellow",
    "green",
    "blue",
    "purple"
  ],
  "decor": [
    {
      "id": "K-H1",
      "kind": "kosha",
      "code": "H1",
      "desc": "أريكة + ورد + خلفية موجة",
      "colors": [
        "white",
        "green",
        "pink"
      ],
      "tags": [
        "natural",
        "wave",
        "soft"
      ],
      "pal": [
        0.141,
        0.457,
        0.151,
        0.097,
        0.04,
        0.035,
        0.0,
        0.0,
        0.008,
        0.058,
        0.006,
        0.007
      ],
      "img": "tansiq/K-H1.jpg",
      "cls": "B",
      "featured": true,
      "price": 2030
    },
    {
      "id": "K-H2",
      "kind": "kosha",
      "code": "H2",
      "desc": "أريكة + ورد",
      "colors": [
        "blue",
        "white"
      ],
      "tags": [
        "modern",
        "soft"
      ],
      "pal": [
        0.007,
        0.26,
        0.031,
        0.435,
        0.062,
        0.0,
        0.0,
        0.009,
        0.006,
        0.071,
        0.119,
        0.0
      ],
      "img": "tansiq/K-H2.jpg",
      "cls": "C",
      "featured": false,
      "price": 1350
    },
    {
      "id": "K-H3",
      "kind": "kosha",
      "code": "H3",
      "desc": "أريكة + ورد",
      "colors": [
        "red",
        "pink",
        "green",
        "beige"
      ],
      "tags": [
        "classic",
        "lush",
        "romantic"
      ],
      "pal": [
        0.209,
        0.059,
        0.218,
        0.081,
        0.321,
        0.044,
        0.014,
        0.006,
        0.002,
        0.006,
        0.041,
        0.0
      ],
      "img": "tansiq/K-H3.jpg",
      "cls": "C",
      "featured": false,
      "price": 1220
    },
    {
      "id": "K-H4",
      "kind": "kosha",
      "code": "H4",
      "desc": "أريكة + ورد + خلفية إطار",
      "colors": [
        "red",
        "pink",
        "white",
        "wood"
      ],
      "tags": [
        "frames",
        "candles",
        "classic"
      ],
      "pal": [
        0.142,
        0.207,
        0.021,
        0.272,
        0.079,
        0.039,
        0.061,
        0.017,
        0.01,
        0.039,
        0.102,
        0.01
      ],
      "img": "tansiq/K-H4.jpg",
      "cls": "C",
      "featured": false,
      "price": 1290
    },
    {
      "id": "K-H5",
      "kind": "kosha",
      "code": "H5",
      "desc": "أريكة + ورد + شموع",
      "colors": [
        "pink",
        "red",
        "beige"
      ],
      "tags": [
        "candles",
        "romantic",
        "lush",
        "classic"
      ],
      "pal": [
        0.009,
        0.196,
        0.059,
        0.267,
        0.159,
        0.094,
        0.051,
        0.046,
        0.008,
        0.014,
        0.096,
        0.001
      ],
      "img": "tansiq/K-H5.jpg",
      "cls": "C",
      "featured": false,
      "price": 1350
    },
    {
      "id": "K-H6",
      "kind": "kosha",
      "code": "H6",
      "desc": "أريكة + ورد + إطارات + أعمدة",
      "colors": [
        "peach",
        "red",
        "wood",
        "beige"
      ],
      "tags": [
        "frames",
        "natural",
        "boho"
      ],
      "pal": [
        0.216,
        0.048,
        0.018,
        0.29,
        0.125,
        0.054,
        0.148,
        0.048,
        0.046,
        0.007,
        0.0,
        0.0
      ],
      "img": "tansiq/K-H6.jpg",
      "cls": "B",
      "featured": false,
      "price": 1490
    },
    {
      "id": "K-H7",
      "kind": "kosha",
      "code": "H7",
      "desc": "أريكة + ورد + إضاءة",
      "colors": [
        "red",
        "pink",
        "gold"
      ],
      "tags": [
        "lighting",
        "romantic",
        "lush"
      ],
      "pal": [
        0.037,
        0.07,
        0.091,
        0.187,
        0.229,
        0.075,
        0.104,
        0.068,
        0.013,
        0.042,
        0.081,
        0.0
      ],
      "img": "tansiq/K-H7.jpg",
      "cls": "C",
      "featured": true,
      "price": 1760
    },
    {
      "id": "K-H8",
      "kind": "kosha",
      "code": "H8",
      "desc": "أريكة + ورد + إطارات",
      "colors": [
        "green",
        "white",
        "wood"
      ],
      "tags": [
        "natural",
        "frames",
        "garden"
      ],
      "pal": [
        0.145,
        0.113,
        0.111,
        0.082,
        0.123,
        0.064,
        0.003,
        0.033,
        0.052,
        0.238,
        0.035,
        0.001
      ],
      "img": "tansiq/K-H8.jpg",
      "cls": "B",
      "featured": false,
      "price": 1620
    },
    {
      "id": "K-H9",
      "kind": "kosha",
      "code": "H9",
      "desc": "أريكة + ورد",
      "colors": [
        "white"
      ],
      "tags": [
        "minimal",
        "drapes",
        "soft"
      ],
      "pal": [
        0.115,
        0.343,
        0.074,
        0.377,
        0.053,
        0.004,
        0.0,
        0.002,
        0.015,
        0.018,
        0.0,
        0.0
      ],
      "img": "tansiq/K-H9.jpg",
      "cls": "C",
      "featured": false,
      "price": 1350
    },
    {
      "id": "K-H10",
      "kind": "kosha",
      "code": "H10",
      "desc": "أريكة + ورد + خلفية موجة",
      "colors": [
        "white",
        "peach",
        "gold"
      ],
      "tags": [
        "wave",
        "candles",
        "classic",
        "drapes"
      ],
      "pal": [
        0.075,
        0.106,
        0.086,
        0.145,
        0.322,
        0.0,
        0.0,
        0.17,
        0.049,
        0.01,
        0.037,
        0.0
      ],
      "img": "tansiq/K-H10.jpg",
      "cls": "B",
      "featured": false,
      "price": 2160
    },
    {
      "id": "K-H11",
      "kind": "kosha",
      "code": "H11",
      "desc": "أريكة + ورد شلال + ستيدج",
      "colors": [
        "white",
        "wood",
        "green"
      ],
      "tags": [
        "heritage",
        "stage",
        "natural"
      ],
      "pal": [
        0.052,
        0.188,
        0.03,
        0.138,
        0.295,
        0.206,
        0.031,
        0.001,
        0.001,
        0.057,
        0.002,
        0.0
      ],
      "img": "tansiq/K-H11.jpg",
      "cls": "B",
      "featured": false,
      "price": 2430
    },
    {
      "id": "K-H12",
      "kind": "kosha",
      "code": "H12",
      "desc": "أريكة + قوس + ورد",
      "colors": [
        "white",
        "green"
      ],
      "tags": [
        "arches",
        "lighting",
        "modern"
      ],
      "pal": [
        0.035,
        0.055,
        0.065,
        0.466,
        0.142,
        0.094,
        0.0,
        0.032,
        0.02,
        0.091,
        0.001,
        0.0
      ],
      "img": "tansiq/K-H12.jpg",
      "cls": "B",
      "featured": false,
      "price": 2160
    },
    {
      "id": "K-H13",
      "kind": "kosha",
      "code": "H13",
      "desc": "أريكة + ورد بعرض المنصة (8 متر)",
      "colors": [
        "blue",
        "white",
        "beige"
      ],
      "tags": [
        "grand",
        "stage",
        "drapes"
      ],
      "pal": [
        0.017,
        0.063,
        0.026,
        0.501,
        0.138,
        0.049,
        0.016,
        0.137,
        0.035,
        0.009,
        0.008,
        0.0
      ],
      "img": "tansiq/K-H13.jpg",
      "cls": "A",
      "featured": false,
      "price": 3110
    },
    {
      "id": "K-H14",
      "kind": "kosha",
      "code": "H14",
      "desc": "أريكة + خلفية + ورد",
      "colors": [
        "green",
        "white"
      ],
      "tags": [
        "wave",
        "lighting",
        "grand",
        "modern",
        "stage"
      ],
      "pal": [
        0.046,
        0.28,
        0.018,
        0.307,
        0.095,
        0.058,
        0.0,
        0.0,
        0.023,
        0.173,
        0.0,
        0.0
      ],
      "img": "tansiq/K-H14.jpg",
      "cls": "A",
      "featured": false,
      "price": 3650
    },
    {
      "id": "K-H15",
      "kind": "kosha",
      "code": "H15",
      "desc": "أريكة + ورد + خلفية",
      "colors": [
        "pink",
        "red"
      ],
      "tags": [
        "glam",
        "lighting",
        "grand"
      ],
      "pal": [
        0.071,
        0.356,
        0.018,
        0.141,
        0.011,
        0.209,
        0.012,
        0.006,
        0.0,
        0.101,
        0.074,
        0.0
      ],
      "img": "tansiq/K-H15.jpg",
      "cls": "A",
      "featured": false,
      "price": 2970
    },
    {
      "id": "K-H16",
      "kind": "kosha",
      "code": "H16",
      "desc": "خلفية + إضاءة + أريكة + ورد",
      "colors": [
        "blue",
        "white"
      ],
      "tags": [
        "wave",
        "lighting",
        "modern",
        "stage",
        "grand"
      ],
      "pal": [
        0.001,
        0.059,
        0.011,
        0.62,
        0.264,
        0.0,
        0.0,
        0.012,
        0.002,
        0.01,
        0.021,
        0.0
      ],
      "img": "tansiq/K-H16.jpg",
      "cls": "A",
      "featured": false,
      "price": 3380
    },
    {
      "id": "K-H17",
      "kind": "kosha",
      "code": "H17",
      "desc": "أريكة + ورد وخلفية بوابة",
      "colors": [
        "pink",
        "purple",
        "green",
        "gold"
      ],
      "tags": [
        "garden",
        "lush",
        "lighting",
        "arches",
        "romantic"
      ],
      "pal": [
        0.005,
        0.005,
        0.002,
        0.264,
        0.135,
        0.071,
        0.046,
        0.237,
        0.203,
        0.032,
        0.0,
        0.0
      ],
      "img": "tansiq/K-H17.jpg",
      "cls": "A",
      "featured": false,
      "price": 2570
    },
    {
      "id": "K-H18",
      "kind": "kosha",
      "code": "H18",
      "desc": "أريكة + ديكور + ورد",
      "colors": [
        "pink",
        "blue",
        "purple",
        "white"
      ],
      "tags": [
        "modern",
        "soft",
        "lush"
      ],
      "pal": [
        0.081,
        0.535,
        0.023,
        0.024,
        0.081,
        0.102,
        0.014,
        0.0,
        0.0,
        0.029,
        0.102,
        0.008
      ],
      "img": "tansiq/K-H18.jpg",
      "cls": "C",
      "featured": false,
      "price": 2300
    },
    {
      "id": "K-H19",
      "kind": "kosha",
      "code": "H19",
      "desc": "أريكة + خلفية موجة + ورد",
      "colors": [
        "white",
        "pink",
        "black"
      ],
      "tags": [
        "grand",
        "wave",
        "drapes",
        "stage"
      ],
      "pal": [
        0.205,
        0.208,
        0.065,
        0.199,
        0.082,
        0.036,
        0.002,
        0.007,
        0.003,
        0.003,
        0.19,
        0.0
      ],
      "img": "tansiq/K-H19.jpg",
      "cls": "A",
      "featured": true,
      "price": 6080
    },
    {
      "id": "K-H20",
      "kind": "kosha",
      "code": "H20",
      "desc": "أريكة + خلفية أقواس + ورد",
      "colors": [
        "pink",
        "red",
        "white"
      ],
      "tags": [
        "arches",
        "classic",
        "grand",
        "romantic"
      ],
      "pal": [
        0.088,
        0.158,
        0.037,
        0.151,
        0.194,
        0.336,
        0.033,
        0.002,
        0.0,
        0.0,
        0.0,
        0.0
      ],
      "img": "tansiq/K-H20.jpg",
      "cls": "A",
      "featured": true,
      "price": 4050
    },
    {
      "id": "K-H21",
      "kind": "kosha",
      "code": "H21",
      "desc": "أريكة + ورد + خلفية موجة",
      "colors": [
        "pink",
        "white",
        "beige"
      ],
      "tags": [
        "drapes",
        "soft",
        "wave"
      ],
      "pal": [
        0.011,
        0.2,
        0.009,
        0.433,
        0.219,
        0.082,
        0.013,
        0.011,
        0.022,
        0.0,
        0.0,
        0.0
      ],
      "img": "tansiq/K-H21.jpg",
      "cls": "B",
      "featured": false,
      "price": 2300
    },
    {
      "id": "K-H22",
      "kind": "kosha",
      "code": "H22",
      "desc": "أريكة + ورد + فراشات مضيئة",
      "colors": [
        "white",
        "peach",
        "pink"
      ],
      "tags": [
        "lighting",
        "modern",
        "romantic"
      ],
      "pal": [
        0.005,
        0.174,
        0.025,
        0.162,
        0.193,
        0.198,
        0.0,
        0.065,
        0.012,
        0.001,
        0.164,
        0.0
      ],
      "img": "tansiq/K-H22.jpg",
      "cls": "B",
      "featured": false,
      "price": 2700
    },
    {
      "id": "K-H23",
      "kind": "kosha",
      "code": "H23",
      "desc": "أريكة + ورد + ديكور",
      "colors": [
        "pink",
        "red",
        "white"
      ],
      "tags": [
        "minimal",
        "soft"
      ],
      "pal": [
        0.083,
        0.252,
        0.017,
        0.233,
        0.263,
        0.116,
        0.027,
        0.006,
        0.0,
        0.001,
        0.002,
        0.0
      ],
      "img": "tansiq/K-H23.jpg",
      "cls": "C",
      "featured": true,
      "price": 1620
    },
    {
      "id": "K-H24",
      "kind": "kosha",
      "code": "H24",
      "desc": "أريكة + ورد + خلفية ميكس أقواس وموجة",
      "colors": [
        "peach",
        "white",
        "wood"
      ],
      "tags": [
        "wave",
        "arches",
        "modern"
      ],
      "pal": [
        0.103,
        0.117,
        0.005,
        0.173,
        0.442,
        0.052,
        0.02,
        0.088,
        0.0,
        0.0,
        0.0,
        0.0
      ],
      "img": "tansiq/K-H24.jpg",
      "cls": "B",
      "featured": true,
      "price": 2300
    },
    {
      "id": "K-H25",
      "kind": "kosha",
      "code": "H25",
      "desc": "أريكة + ورد + خلفية أقواس 8 متر",
      "colors": [
        "peach",
        "white"
      ],
      "tags": [
        "arches",
        "grand",
        "stage"
      ],
      "pal": [
        0.036,
        0.182,
        0.017,
        0.382,
        0.28,
        0.036,
        0.017,
        0.037,
        0.001,
        0.008,
        0.003,
        0.002
      ],
      "img": "tansiq/K-H25.jpg",
      "cls": "A",
      "featured": false,
      "price": 4860
    },
    {
      "id": "E-A100",
      "kind": "entrance",
      "code": "A100",
      "desc": "خلفية + مرآة + طاولة + فازة + تزيين ورد",
      "colors": [
        "white",
        "pink"
      ],
      "tags": [
        "arches",
        "modern",
        "calligraphy",
        "candles"
      ],
      "pal": [
        0.134,
        0.092,
        0.19,
        0.257,
        0.114,
        0.082,
        0.014,
        0.019,
        0.0,
        0.028,
        0.069,
        0.001
      ],
      "img": "tansiq/E-A100.jpg",
      "price": 950
    },
    {
      "id": "E-A101",
      "kind": "entrance",
      "code": "A101",
      "desc": "خلفية + فازات + تزيين ورد",
      "colors": [
        "pink",
        "white",
        "wood"
      ],
      "tags": [
        "candles",
        "classic",
        "calligraphy"
      ],
      "pal": [
        0.114,
        0.112,
        0.102,
        0.047,
        0.345,
        0.043,
        0.03,
        0.094,
        0.008,
        0.024,
        0.079,
        0.004
      ],
      "img": "tansiq/E-A101.jpg",
      "price": 1350
    },
    {
      "id": "E-A102",
      "kind": "entrance",
      "code": "A102",
      "desc": "مرآة + تزيين ورد + طاولة + فازة",
      "colors": [
        "white",
        "gold"
      ],
      "tags": [
        "mirrors",
        "heritage"
      ],
      "pal": [
        0.036,
        0.217,
        0.077,
        0.09,
        0.146,
        0.018,
        0.0,
        0.069,
        0.018,
        0.071,
        0.257,
        0.001
      ],
      "img": "tansiq/E-A102.jpg",
      "price": 810
    },
    {
      "id": "E-A107",
      "kind": "entrance",
      "code": "A107",
      "desc": "خلفية خشبية + ستارة + فازة + تزيين + إضاءة",
      "colors": [
        "wood",
        "pink",
        "white"
      ],
      "tags": [
        "calligraphy",
        "boho"
      ],
      "pal": [
        0.121,
        0.084,
        0.122,
        0.045,
        0.085,
        0.33,
        0.162,
        0.01,
        0.002,
        0.004,
        0.022,
        0.014
      ],
      "img": "tansiq/E-A107.jpg",
      "price": 1150
    },
    {
      "id": "E-A109",
      "kind": "entrance",
      "code": "A109",
      "desc": "خلفية قوس + صورة + تزيين ورد",
      "colors": [
        "purple",
        "white"
      ],
      "tags": [
        "arches",
        "graduation"
      ],
      "pal": [
        0.029,
        0.177,
        0.047,
        0.077,
        0.122,
        0.13,
        0.008,
        0.271,
        0.017,
        0.002,
        0.045,
        0.076
      ],
      "img": "tansiq/E-A109.jpg",
      "price": 880
    },
    {
      "id": "E-A110",
      "kind": "entrance",
      "code": "A110",
      "desc": "أقواس + شلال ورد",
      "colors": [
        "pink",
        "red",
        "peach",
        "wood"
      ],
      "tags": [
        "arches",
        "lush"
      ],
      "pal": [
        0.034,
        0.014,
        0.071,
        0.149,
        0.313,
        0.03,
        0.012,
        0.334,
        0.031,
        0.008,
        0.002,
        0.0
      ],
      "img": "tansiq/E-A110.jpg",
      "price": 1220
    },
    {
      "id": "E-A112",
      "kind": "entrance",
      "code": "A112",
      "desc": "إطارات + ستائر + تزيين ورد",
      "colors": [
        "pink",
        "wood"
      ],
      "tags": [
        "frames",
        "drapes",
        "lush",
        "romantic"
      ],
      "pal": [
        0.026,
        0.063,
        0.204,
        0.112,
        0.038,
        0.351,
        0.0,
        0.003,
        0.022,
        0.121,
        0.058,
        0.001
      ],
      "img": "tansiq/E-A112.jpg",
      "price": 1080
    },
    {
      "id": "E-A113",
      "kind": "entrance",
      "code": "A113",
      "desc": "طاولة + مرايا + تزيين ورد",
      "colors": [
        "white",
        "green"
      ],
      "tags": [
        "mirrors",
        "lighting",
        "modern",
        "grand"
      ],
      "pal": [
        0.076,
        0.196,
        0.269,
        0.215,
        0.052,
        0.043,
        0.0,
        0.001,
        0.007,
        0.055,
        0.072,
        0.013
      ],
      "img": "tansiq/E-A113.jpg",
      "price": 2300
    },
    {
      "id": "E-A114",
      "kind": "entrance",
      "code": "A114",
      "desc": "خلفية + مرايا + تزيين",
      "colors": [
        "white",
        "peach",
        "red"
      ],
      "tags": [
        "mirrors",
        "modern",
        "wave"
      ],
      "pal": [
        0.192,
        0.127,
        0.056,
        0.234,
        0.205,
        0.006,
        0.014,
        0.121,
        0.029,
        0.015,
        0.001,
        0.0
      ],
      "img": "tansiq/E-A114.jpg",
      "price": 1220
    },
    {
      "id": "E-A115",
      "kind": "entrance",
      "code": "A115",
      "desc": "مرايا + خلفية + ورد",
      "colors": [
        "white",
        "beige",
        "peach"
      ],
      "tags": [
        "mirrors",
        "modern",
        "candles"
      ],
      "pal": [
        0.04,
        0.061,
        0.118,
        0.269,
        0.27,
        0.02,
        0.008,
        0.145,
        0.023,
        0.001,
        0.034,
        0.012
      ],
      "img": "tansiq/E-A115.jpg",
      "price": 950
    },
    {
      "id": "E-A116",
      "kind": "entrance",
      "code": "A116",
      "desc": "مرايا + شموع + ديكور وورد",
      "colors": [
        "white",
        "gold"
      ],
      "tags": [
        "mirrors",
        "candles",
        "minimal",
        "modern"
      ],
      "pal": [
        0.033,
        0.051,
        0.089,
        0.207,
        0.423,
        0.003,
        0.0,
        0.13,
        0.052,
        0.005,
        0.006,
        0.0
      ],
      "img": "tansiq/E-A116.jpg",
      "price": 810
    },
    {
      "id": "E-A117",
      "kind": "entrance",
      "code": "A117",
      "desc": "لوحة + مرايا + تزيين",
      "colors": [
        "red",
        "white",
        "black"
      ],
      "tags": [
        "calligraphy",
        "modern"
      ],
      "pal": [
        0.141,
        0.087,
        0.243,
        0.174,
        0.162,
        0.062,
        0.068,
        0.009,
        0.021,
        0.026,
        0.005,
        0.0
      ],
      "img": "tansiq/E-A117.jpg",
      "price": 950
    },
    {
      "id": "E-A118",
      "kind": "entrance",
      "code": "A118",
      "desc": "مرايا كبيرة + ديكور + ورد",
      "colors": [
        "pink",
        "green",
        "white"
      ],
      "tags": [
        "mirrors",
        "modern"
      ],
      "pal": [
        0.085,
        0.154,
        0.068,
        0.127,
        0.032,
        0.209,
        0.042,
        0.001,
        0.004,
        0.14,
        0.137,
        0.0
      ],
      "img": "tansiq/E-A118.jpg",
      "price": 1150
    },
    {
      "id": "E-A119",
      "kind": "entrance",
      "code": "A119",
      "desc": "مرايا + خلفية + ورد",
      "colors": [
        "pink",
        "beige",
        "white"
      ],
      "tags": [
        "mirrors",
        "arches",
        "candles"
      ],
      "pal": [
        0.029,
        0.051,
        0.11,
        0.43,
        0.22,
        0.061,
        0.022,
        0.024,
        0.006,
        0.022,
        0.018,
        0.007
      ],
      "img": "tansiq/E-A119.jpg",
      "price": 1150
    },
    {
      "id": "E-A122",
      "kind": "entrance",
      "code": "A122",
      "desc": "مرايا + خلفية أرفف + دولاب عبايات",
      "colors": [
        "purple",
        "pink",
        "wood"
      ],
      "tags": [
        "boho",
        "drapes"
      ],
      "pal": [
        0.078,
        0.115,
        0.174,
        0.057,
        0.098,
        0.179,
        0.0,
        0.035,
        0.0,
        0.049,
        0.082,
        0.133
      ],
      "img": "tansiq/E-A122.jpg",
      "price": 1760
    },
    {
      "id": "R-H1100",
      "kind": "table",
      "code": "H1100",
      "desc": "خلفية + طاولة + فازة + تزيين ورد",
      "colors": [
        "white",
        "pink"
      ],
      "tags": [
        "drapes",
        "arches",
        "soft"
      ],
      "pal": [
        0.05,
        0.364,
        0.003,
        0.109,
        0.443,
        0.013,
        0.003,
        0.014,
        0.0,
        0.0,
        0.0,
        0.0
      ],
      "img": "tansiq/R-H1100.jpg",
      "type": "طاولة استقبال",
      "price": 1220
    },
    {
      "id": "R-H1101",
      "kind": "table",
      "code": "H1101",
      "desc": "طاولات بخلفية + إضاءة + تزيين ورد",
      "colors": [
        "pink",
        "red",
        "peach"
      ],
      "tags": [
        "lighting",
        "modern"
      ],
      "pal": [
        0.054,
        0.04,
        0.016,
        0.23,
        0.242,
        0.034,
        0.025,
        0.351,
        0.008,
        0.0,
        0.0,
        0.0
      ],
      "img": "tansiq/R-H1101.jpg",
      "type": "طاولة استقبال",
      "price": 1080
    },
    {
      "id": "R-H1102",
      "kind": "table",
      "code": "H1102",
      "desc": "طاولات متدرجة + خلفية + تزيين ورد",
      "colors": [
        "wood",
        "white",
        "green"
      ],
      "tags": [
        "frames",
        "classic",
        "natural"
      ],
      "pal": [
        0.035,
        0.076,
        0.119,
        0.169,
        0.369,
        0.016,
        0.0,
        0.099,
        0.027,
        0.022,
        0.067,
        0.0
      ],
      "img": "tansiq/R-H1102.jpg",
      "type": "طاولة استقبال",
      "price": 1220
    },
    {
      "id": "R-H1103",
      "kind": "table",
      "code": "H1103",
      "desc": "طاولات متدرجة + خلفية + ورد مضيء",
      "colors": [
        "white",
        "pink",
        "green"
      ],
      "tags": [
        "calligraphy",
        "lighting"
      ],
      "pal": [
        0.04,
        0.143,
        0.114,
        0.122,
        0.196,
        0.035,
        0.002,
        0.169,
        0.06,
        0.087,
        0.03,
        0.001
      ],
      "img": "tansiq/R-H1103.jpg",
      "type": "طاولة استقبال",
      "price": 950
    },
    {
      "id": "R-H1105",
      "kind": "table",
      "code": "H1105",
      "desc": "طاولة بخلفية",
      "colors": [
        "green",
        "peach",
        "pink"
      ],
      "tags": [
        "mirrors",
        "wave",
        "modern"
      ],
      "pal": [
        0.004,
        0.254,
        0.015,
        0.333,
        0.082,
        0.086,
        0.068,
        0.027,
        0.111,
        0.016,
        0.003,
        0.0
      ],
      "img": "tansiq/R-H1105.jpg",
      "type": "طاولة استقبال",
      "price": 1080
    },
    {
      "id": "R-H1106",
      "kind": "table",
      "code": "H1106",
      "desc": "طاولات متدرجة + خلفية + ستارة",
      "colors": [
        "white",
        "purple"
      ],
      "tags": [
        "drapes",
        "minimal",
        "modern"
      ],
      "pal": [
        0.169,
        0.224,
        0.04,
        0.228,
        0.186,
        0.073,
        0.0,
        0.002,
        0.004,
        0.011,
        0.001,
        0.063
      ],
      "img": "tansiq/R-H1106.jpg",
      "type": "طاولة استقبال",
      "price": 1350
    },
    {
      "id": "R-H1109",
      "kind": "table",
      "code": "H1109",
      "desc": "طاولات متدرجة + أقواس",
      "colors": [
        "white",
        "green",
        "gold"
      ],
      "tags": [
        "arches",
        "heritage",
        "classic"
      ],
      "pal": [
        0.09,
        0.183,
        0.099,
        0.134,
        0.138,
        0.001,
        0.0,
        0.006,
        0.065,
        0.232,
        0.052,
        0.0
      ],
      "img": "tansiq/R-H1109.jpg",
      "type": "طاولة استقبال",
      "price": 810
    },
    {
      "id": "R-H1110",
      "kind": "table",
      "code": "H1110",
      "desc": "طاولات متدرجة + خلفية",
      "colors": [
        "white",
        "beige"
      ],
      "tags": [
        "minimal",
        "arches"
      ],
      "pal": [
        0.029,
        0.254,
        0.034,
        0.474,
        0.189,
        0.009,
        0.0,
        0.004,
        0.003,
        0.003,
        0.0,
        0.001
      ],
      "img": "tansiq/R-H1110.jpg",
      "type": "طاولة استقبال",
      "price": 1620
    },
    {
      "id": "R-H1111",
      "kind": "table",
      "code": "H1111",
      "desc": "طاولة + طاولات كيك",
      "colors": [
        "white",
        "beige",
        "blue"
      ],
      "tags": [
        "lighting",
        "modern"
      ],
      "pal": [
        0.034,
        0.266,
        0.022,
        0.191,
        0.393,
        0.002,
        0.0,
        0.046,
        0.01,
        0.019,
        0.017,
        0.0
      ],
      "img": "tansiq/R-H1111.jpg",
      "type": "طاولة شبكة",
      "price": 950
    },
    {
      "id": "R-H1112",
      "kind": "table",
      "code": "H1112",
      "desc": "طاولة متدرجة + تزيين ورد",
      "colors": [
        "white",
        "red",
        "pink"
      ],
      "tags": [
        "calligraphy",
        "modern",
        "wave"
      ],
      "pal": [
        0.072,
        0.238,
        0.132,
        0.222,
        0.133,
        0.05,
        0.056,
        0.001,
        0.001,
        0.005,
        0.09,
        0.0
      ],
      "img": "tansiq/R-H1112.jpg",
      "type": "طاولة استقبال",
      "price": 1350
    },
    {
      "id": "R-H1113",
      "kind": "table",
      "code": "H1113",
      "desc": "طاولة + خلفية",
      "colors": [
        "wood",
        "gold",
        "white"
      ],
      "tags": [
        "calligraphy",
        "frames",
        "classic"
      ],
      "pal": [
        0.109,
        0.037,
        0.22,
        0.267,
        0.122,
        0.204,
        0.001,
        0.014,
        0.023,
        0.0,
        0.001,
        0.003
      ],
      "img": "tansiq/R-H1113.jpg",
      "type": "طاولة استقبال",
      "price": 1020
    },
    {
      "id": "R-H1114",
      "kind": "table",
      "code": "H1114",
      "desc": "طاولات متدرجة + تزيين ورد",
      "colors": [
        "pink",
        "beige"
      ],
      "tags": [
        "calligraphy",
        "soft",
        "lush"
      ],
      "pal": [
        0.05,
        0.315,
        0.007,
        0.039,
        0.114,
        0.4,
        0.064,
        0.003,
        0.002,
        0.007,
        0.0,
        0.0
      ],
      "img": "tansiq/R-H1114.jpg",
      "type": "طاولة استقبال",
      "price": 1220
    },
    {
      "id": "T-5000",
      "kind": "terrace",
      "code": "5000",
      "desc": "تراس",
      "colors": [
        "blue",
        "white"
      ],
      "tags": [
        "lighting",
        "glam",
        "modern"
      ],
      "pal": [
        0.006,
        0.013,
        0.278,
        0.184,
        0.026,
        0.006,
        0.0,
        0.008,
        0.082,
        0.002,
        0.391,
        0.003
      ],
      "img": "tansiq/T-5000.jpg",
      "price": 5400
    },
    {
      "id": "T-5001",
      "kind": "terrace",
      "code": "5001",
      "desc": "تراس",
      "colors": [
        "pink",
        "white",
        "green"
      ],
      "tags": [
        "lush",
        "romantic",
        "garden"
      ],
      "pal": [
        0.01,
        0.294,
        0.006,
        0.176,
        0.41,
        0.075,
        0.0,
        0.006,
        0.005,
        0.008,
        0.01,
        0.001
      ],
      "img": "tansiq/T-5001.jpg",
      "price": 6080
    },
    {
      "id": "T-5002",
      "kind": "terrace",
      "code": "5002",
      "desc": "تراس",
      "colors": [
        "green",
        "pink",
        "purple"
      ],
      "tags": [
        "garden",
        "natural",
        "lush"
      ],
      "pal": [
        0.024,
        0.14,
        0.114,
        0.167,
        0.073,
        0.174,
        0.0,
        0.033,
        0.049,
        0.055,
        0.139,
        0.032
      ],
      "img": "tansiq/T-5002.jpg",
      "price": 6080
    },
    {
      "id": "T-5003",
      "kind": "terrace",
      "code": "5003",
      "desc": "تراس",
      "colors": [
        "white"
      ],
      "tags": [
        "glam",
        "lighting",
        "grand"
      ],
      "pal": [
        0.049,
        0.025,
        0.113,
        0.03,
        0.307,
        0.004,
        0.0,
        0.095,
        0.014,
        0.001,
        0.359,
        0.001
      ],
      "img": "tansiq/T-5003.jpg",
      "price": 6080
    },
    {
      "id": "T-5004",
      "kind": "terrace",
      "code": "5004",
      "desc": "تراس بطول 18 متر",
      "colors": [
        "white"
      ],
      "tags": [
        "glam",
        "grand",
        "classic"
      ],
      "pal": [
        0.01,
        0.099,
        0.163,
        0.145,
        0.075,
        0.009,
        0.0,
        0.045,
        0.188,
        0.0,
        0.241,
        0.025
      ],
      "img": "tansiq/T-5004.jpg",
      "price": 4730
    },
    {
      "id": "T-5005",
      "kind": "terrace",
      "code": "5005",
      "desc": "تراس بطول 18 متر",
      "colors": [
        "pink",
        "red"
      ],
      "tags": [
        "glam",
        "lighting"
      ],
      "pal": [
        0.005,
        0.013,
        0.197,
        0.087,
        0.055,
        0.134,
        0.404,
        0.0,
        0.002,
        0.087,
        0.001,
        0.017
      ],
      "img": "tansiq/T-5005.jpg",
      "price": 5400
    },
    {
      "id": "S-s1",
      "kind": "vip",
      "code": "s1",
      "desc": "طاولة بيضاوية مدرجة",
      "colors": [
        "white",
        "green",
        "pink"
      ],
      "tags": [
        "modern"
      ],
      "pal": [
        0.056,
        0.284,
        0.116,
        0.163,
        0.183,
        0.073,
        0.007,
        0.001,
        0.062,
        0.055,
        0.0,
        0.0
      ],
      "img": "tansiq/S-s1.jpg",
      "price": 810
    },
    {
      "id": "S-s2",
      "kind": "vip",
      "code": "s2",
      "desc": "طاولة زجاج",
      "colors": [
        "white",
        "green"
      ],
      "tags": [
        "modern",
        "minimal"
      ],
      "pal": [
        0.071,
        0.126,
        0.05,
        0.119,
        0.273,
        0.142,
        0.0,
        0.129,
        0.002,
        0.084,
        0.005,
        0.0
      ],
      "img": "tansiq/S-s2.jpg",
      "price": 810
    },
    {
      "id": "S-s3",
      "kind": "vip",
      "code": "s3",
      "desc": "طاولة منحنية",
      "colors": [
        "beige",
        "white",
        "green"
      ],
      "tags": [
        "grand"
      ],
      "pal": [
        0.032,
        0.229,
        0.038,
        0.16,
        0.266,
        0.068,
        0.0,
        0.093,
        0.005,
        0.002,
        0.09,
        0.017
      ],
      "img": "tansiq/S-s3.jpg",
      "price": 1350
    },
    {
      "id": "S-s4",
      "kind": "vip",
      "code": "s4",
      "desc": "طاولة دائرية مدرجة",
      "colors": [
        "beige",
        "peach",
        "gold"
      ],
      "tags": [
        "classic"
      ],
      "pal": [
        0.073,
        0.113,
        0.117,
        0.162,
        0.178,
        0.073,
        0.005,
        0.216,
        0.035,
        0.02,
        0.002,
        0.007
      ],
      "img": "tansiq/S-s4.jpg",
      "price": 1350
    },
    {
      "id": "S-s5",
      "kind": "vip",
      "code": "s5",
      "desc": "طاولة حرف S",
      "colors": [
        "white",
        "purple",
        "pink"
      ],
      "tags": [
        "lighting",
        "modern"
      ],
      "pal": [
        0.02,
        0.09,
        0.015,
        0.178,
        0.037,
        0.057,
        0.146,
        0.01,
        0.008,
        0.063,
        0.101,
        0.276
      ],
      "img": "tansiq/S-s5.jpg",
      "price": 1080
    },
    {
      "id": "S-s6",
      "kind": "vip",
      "code": "s6",
      "desc": "طاولة مموجة",
      "colors": [
        "pink"
      ],
      "tags": [
        "modern",
        "soft",
        "romantic"
      ],
      "pal": [
        0.094,
        0.045,
        0.042,
        0.056,
        0.416,
        0.122,
        0.055,
        0.111,
        0.01,
        0.016,
        0.034,
        0.0
      ],
      "img": "tansiq/S-s6.jpg",
      "price": 950
    },
    {
      "id": "S-s7",
      "kind": "vip",
      "code": "s7",
      "desc": "طاولة مدرجة وبيضاوية",
      "colors": [
        "wood",
        "red"
      ],
      "tags": [
        "classic"
      ],
      "pal": [
        0.064,
        0.338,
        0.094,
        0.05,
        0.05,
        0.237,
        0.115,
        0.0,
        0.008,
        0.025,
        0.019,
        0.0
      ],
      "img": "tansiq/S-s7.jpg",
      "price": 680
    }
  ],
  "venues": [
    {
      "id": "amaken",
      "name": "قاعة الأماكن للمناسبات",
      "type": "قاعة",
      "area": "الرمال",
      "capMen": 120,
      "capWomen": 120,
      "price": {
        "mid": 11000,
        "we": 13000,
        "fri": 13000
      },
      "mode": "القاعة كاملة · قسمين منفصلين",
      "photos": [
        "halls/amaken-1.jpg",
        "halls/amaken-2.jpg",
        "halls/amaken-3.jpg"
      ],
      "tempPhotos": true
    },
    {
      "id": "masina",
      "name": "منتجع ماسينا",
      "type": "منتجع",
      "area": "العارض",
      "capMen": 90,
      "capWomen": 70,
      "price": {
        "mid": 13000,
        "we": 15000,
        "fri": 15000
      },
      "mode": "قسم رجال + قسم نساء",
      "photos": [
        "halls/masina-1.jpg",
        "halls/masina-2.jpg"
      ],
      "tempPhotos": true
    },
    {
      "id": "aseeb2",
      "name": "عسيب نجد · القاعة الثانية",
      "type": "منتجع",
      "area": "العمارية",
      "capMen": 80,
      "capWomen": 80,
      "price": {
        "mid": 20000,
        "we": 20000,
        "fri": 20000
      },
      "mode": "قسم رجال + قسم نساء",
      "photos": [
        "halls/aseeb-1.jpg",
        "halls/aseeb-2.jpg",
        "halls/aseeb-3.jpg",
        "halls/aseeb-4.jpg"
      ],
      "tempPhotos": true
    },
    {
      "id": "kindah",
      "name": "منتجع كندة",
      "type": "منتجع",
      "area": "الجبيلة",
      "capMen": 250,
      "capWomen": 250,
      "price": {
        "mid": 24000,
        "we": 30000,
        "fri": 30000
      },
      "mode": "قسم رجال + قسم نساء",
      "photos": [
        "halls/kindah-1.jpg",
        "halls/kindah-2.jpg",
        "halls/kindah-3.jpg",
        "halls/kindah-4.jpg"
      ],
      "tempPhotos": true
    },
    {
      "id": "lumiere",
      "name": "قاعة لومير",
      "type": "قاعة",
      "area": "الرمال",
      "capMen": 200,
      "capWomen": 200,
      "price": {
        "mid": 30000,
        "we": null,
        "fri": null
      },
      "mode": "قسم رجال + قسم نساء",
      "photos": [
        "halls/lumiere-1.jpg",
        "halls/lumiere-2.jpg",
        "halls/lumiere-3.jpg",
        "halls/lumiere-4.jpg",
        "halls/lumiere-5.jpg"
      ],
      "tempPhotos": true
    },
    {
      "id": "aseeb1",
      "name": "عسيب نجد · القاعة الأولى",
      "type": "منتجع",
      "area": "العمارية",
      "capMen": 150,
      "capWomen": 150,
      "price": {
        "mid": 34000,
        "we": 34000,
        "fri": 34000
      },
      "mode": "قسم رجال + قسم نساء",
      "photos": [
        "halls/aseeb-1.jpg",
        "halls/aseeb-2.jpg",
        "halls/aseeb-3.jpg",
        "halls/aseeb-4.jpg"
      ],
      "tempPhotos": true
    }
  ]
};

// ---- Phase P: sale prices and venue list come from the approved price file (tklhCatalog.v2) ----
for (const item of CATALOG.decor) { const p = V2.decor[item.id]; if (p) { item.price = p.base; item.solo = p.solo; } }
const previousVenues = CATALOG.venues;
/** Every venue kept in code; `active: false` ones (قاعة الأماكن، قاعة لومير) are hidden from customers, not deleted. */
export const ALL_VENUES: Venue[] = [
  ...V2.venues.map(v => { const old = previousVenues.find(o => o.id === v.id); return { id: v.id, name: v.name, type: v.type, area: v.area, capMen: v.men, capWomen: v.women, price: v.base, solo: v.solo, mode: v.mode, photos: v.photosPending ? [] : old?.photos ?? [], tempPhotos: !v.photosPending && (old?.tempPhotos ?? false), photosPending: v.photosPending, active: true }; }),
  ...previousVenues.filter(o => !V2.venues.some(v => v.id === o.id)).map(o => ({ ...o, active: false })),
];
CATALOG.venues = ALL_VENUES.filter(v => v.active);

// Paths starting with "/" are files served by the site itself (e.g. /cars/...), everything else lives in the catalog bucket.
export const assetUrl = (path: string) => path.startsWith("/") ? path : supabase.storage.from(CATALOG.bucket).getPublicUrl(path).data.publicUrl;
