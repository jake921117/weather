/* 全臺 22 縣市與主要行政區座標，以及中央氣象署雷達圖資對應設定 */

(function (global) {
  "use strict";

  var CWA_RADARS = {
    RCSL: {
      code: "RCSL",
      name: "新北樹林防災降雨雷達（北部）",
      url: "https://www.cwa.gov.tw/Data/radar_rain/CV1_RCSL_1000/CV1_RCSL_1000.png",
      fallbackUrl: "https://www.cwa.gov.tw/Data/radar/CV1_TW_3600.png"
    },
    RCNT: {
      code: "RCNT",
      name: "臺中南屯防災降雨雷達（中部）",
      url: "https://www.cwa.gov.tw/Data/radar_rain/CV1_RCNT_1000/CV1_RCNT_1000.png",
      fallbackUrl: "https://www.cwa.gov.tw/Data/radar/CV1_TW_3600.png"
    },
    RCLY: {
      code: "RCLY",
      name: "高雄林園防災降雨雷達（南部）",
      url: "https://www.cwa.gov.tw/Data/radar_rain/CV1_RCLY_1000/CV1_RCLY_1000.png",
      fallbackUrl: "https://www.cwa.gov.tw/Data/radar/CV1_TW_3600.png"
    },
    TW: {
      code: "TW",
      name: "全臺雷達整合回波圖",
      url: "https://www.cwa.gov.tw/Data/radar/CV1_TW_3600.png",
      fallbackUrl: "https://www.cwa.gov.tw/Data/radar/CV1_3600.png"
    }
  };

  var TW_LOCATIONS = [
    {
      county: "臺北市",
      radar: "RCSL",
      districts: [
        { name: "中正區", lat: 25.0324, lon: 121.5183 },
        { name: "信義區", lat: 25.0330, lon: 121.5654 },
        { name: "大安區", lat: 25.0267, lon: 121.5435 },
        { name: "中山區", lat: 25.0644, lon: 121.5335 },
        { name: "松山區", lat: 25.0497, lon: 121.5772 },
        { name: "大同區", lat: 25.0634, lon: 121.5130 },
        { name: "萬華區", lat: 25.0341, lon: 121.4997 },
        { name: "文山區", lat: 24.9890, lon: 121.5704 },
        { name: "南港區", lat: 25.0553, lon: 121.6068 },
        { name: "內湖區", lat: 25.0697, lon: 121.5889 },
        { name: "士林區", lat: 25.0928, lon: 121.5246 },
        { name: "北投區", lat: 25.1324, lon: 121.5013 }
      ]
    },
    {
      county: "新北市",
      radar: "RCSL",
      districts: [
        { name: "板橋區", lat: 25.0119, lon: 121.4628 },
        { name: "三重區", lat: 25.0615, lon: 121.4881 },
        { name: "中和區", lat: 24.9994, lon: 121.4988 },
        { name: "永和區", lat: 25.0080, lon: 121.5162 },
        { name: "新莊區", lat: 25.0359, lon: 121.4504 },
        { name: "新店區", lat: 24.9675, lon: 121.5417 },
        { name: "土城區", lat: 24.9722, lon: 121.4433 },
        { name: "蘆洲區", lat: 25.0849, lon: 121.4737 },
        { name: "樹林區", lat: 24.9933, lon: 121.4205 },
        { name: "汐止區", lat: 25.0672, lon: 121.6584 },
        { name: "淡水區", lat: 25.1695, lon: 121.4408 },
        { name: "林口區", lat: 25.0775, lon: 121.3916 },
        { name: "三峽區", lat: 24.9344, lon: 121.3690 },
        { name: "瑞芳區", lat: 25.1093, lon: 121.8060 }
      ]
    },
    {
      county: "基隆市",
      radar: "RCSL",
      districts: [
        { name: "仁愛區", lat: 25.1283, lon: 121.7419 },
        { name: "中正區", lat: 25.1456, lon: 121.7736 },
        { name: "信義區", lat: 25.1337, lon: 121.7662 },
        { name: "中山區", lat: 25.1457, lon: 121.7327 },
        { name: "安樂區", lat: 25.1394, lon: 121.7145 },
        { name: "暖暖區", lat: 25.0998, lon: 121.7364 },
        { name: "七堵區", lat: 25.0956, lon: 121.7131 }
      ]
    },
    {
      county: "桃園市",
      radar: "RCSL",
      districts: [
        { name: "桃園區", lat: 24.9936, lon: 121.3010 },
        { name: "中壢區", lat: 24.9537, lon: 121.2256 },
        { name: "平鎮區", lat: 24.9457, lon: 121.2183 },
        { name: "八德區", lat: 24.9288, lon: 121.2846 },
        { name: "蘆竹區", lat: 25.0454, lon: 121.2929 },
        { name: "龜山區", lat: 24.9924, lon: 121.3382 },
        { name: "大園區", lat: 25.0644, lon: 121.1966 },
        { name: "楊梅區", lat: 24.9076, lon: 121.1459 },
        { name: "龍潭區", lat: 24.8639, lon: 121.2165 },
        { name: "大溪區", lat: 24.8806, lon: 121.2869 }
      ]
    },
    {
      county: "新竹市",
      radar: "RCSL",
      districts: [
        { name: "東區", lat: 24.8039, lon: 120.9911 },
        { name: "北區", lat: 24.8152, lon: 120.9635 },
        { name: "香山區", lat: 24.7695, lon: 120.9189 }
      ]
    },
    {
      county: "新竹縣",
      radar: "RCSL",
      districts: [
        { name: "竹北市", lat: 24.8387, lon: 121.0177 },
        { name: "竹東鎮", lat: 24.7364, lon: 121.0867 },
        { name: "湖口鄉", lat: 24.9032, lon: 121.0439 },
        { name: "新豐鄉", lat: 24.8997, lon: 120.9830 },
        { name: "新埔鎮", lat: 24.8286, lon: 121.0728 },
        { name: "關西鎮", lat: 24.7927, lon: 121.1765 }
      ]
    },
    {
      county: "苗栗縣",
      radar: "RCNT",
      districts: [
        { name: "苗栗市", lat: 24.5602, lon: 120.8214 },
        { name: "頭份市", lat: 24.6877, lon: 120.9126 },
        { name: "竹南鎮", lat: 24.6860, lon: 120.8767 },
        { name: "苑裡鎮", lat: 24.4414, lon: 120.6540 },
        { name: "通霄鎮", lat: 24.4892, lon: 120.6766 },
        { name: "後龍鎮", lat: 24.6164, lon: 120.7862 }
      ]
    },
    {
      county: "臺中市",
      radar: "RCNT",
      districts: [
        { name: "西屯區", lat: 24.1632, lon: 120.6407 },
        { name: "北屯區", lat: 24.1823, lon: 120.7130 },
        { name: "南屯區", lat: 24.1381, lon: 120.6406 },
        { name: "西區", lat: 24.1422, lon: 120.6694 },
        { name: "北區", lat: 24.1566, lon: 120.6820 },
        { name: "中區", lat: 24.1424, lon: 120.6815 },
        { name: "南區", lat: 24.1225, lon: 120.6634 },
        { name: "東區", lat: 24.1372, lon: 120.7039 },
        { name: "豐原區", lat: 24.2521, lon: 120.7185 },
        { name: "大里區", lat: 24.0994, lon: 120.6776 },
        { name: "太平區", lat: 24.1264, lon: 120.7185 },
        { name: "烏日區", lat: 24.1060, lon: 120.6238 },
        { name: "沙鹿區", lat: 24.2369, lon: 120.5660 },
        { name: "清水區", lat: 24.2686, lon: 120.5768 }
      ]
    },
    {
      county: "彰化縣",
      radar: "RCNT",
      districts: [
        { name: "彰化市", lat: 24.0796, lon: 120.5426 },
        { name: "員林市", lat: 23.9590, lon: 120.5746 },
        { name: "鹿港鎮", lat: 24.0569, lon: 120.4346 },
        { name: "和美鎮", lat: 24.1112, lon: 120.4981 },
        { name: "溪湖鎮", lat: 23.9621, lon: 120.4796 },
        { name: "田中鎮", lat: 23.8588, lon: 120.5858 }
      ]
    },
    {
      county: "南投縣",
      radar: "RCNT",
      districts: [
        { name: "南投市", lat: 23.9157, lon: 120.6869 },
        { name: "草屯鎮", lat: 23.9776, lon: 120.6844 },
        { name: "埔里鎮", lat: 23.9663, lon: 120.9695 },
        { name: "竹山鎮", lat: 23.7563, lon: 120.6826 },
        { name: "集集鎮", lat: 23.8266, lon: 120.7834 },
        { name: "魚池鄉", lat: 23.8961, lon: 120.9355 }
      ]
    },
    {
      county: "雲林縣",
      radar: "RCNT",
      districts: [
        { name: "斗六市", lat: 23.7094, lon: 120.5431 },
        { name: "虎尾鎮", lat: 23.7082, lon: 120.4313 },
        { name: "西螺鎮", lat: 23.8001, lon: 120.4659 },
        { name: "北港鎮", lat: 23.5680, lon: 120.3025 },
        { name: "斗南鎮", lat: 23.6795, lon: 120.4791 },
        { name: "麥寮鄉", lat: 23.7495, lon: 120.2520 }
      ]
    },
    {
      county: "嘉義市",
      radar: "RCLY",
      districts: [
        { name: "東區", lat: 23.4810, lon: 120.4619 },
        { name: "西區", lat: 23.4801, lon: 120.4368 }
      ]
    },
    {
      county: "嘉義縣",
      radar: "RCLY",
      districts: [
        { name: "太保市", lat: 23.4590, lon: 120.3327 },
        { name: "朴子市", lat: 23.4650, lon: 120.2471 },
        { name: "民雄鄉", lat: 23.5514, lon: 120.4286 },
        { name: "水上鄉", lat: 23.4281, lon: 120.3979 },
        { name: "中埔鄉", lat: 23.4251, lon: 120.5229 },
        { name: "阿里山鄉", lat: 23.5082, lon: 120.8022 }
      ]
    },
    {
      county: "臺南市",
      radar: "RCLY",
      districts: [
        { name: "中西區", lat: 22.9917, lon: 120.1973 },
        { name: "東區", lat: 22.9804, lon: 120.2239 },
        { name: "南區", lat: 22.9614, lon: 120.1886 },
        { name: "北區", lat: 23.0108, lon: 120.2072 },
        { name: "安平區", lat: 22.9987, lon: 120.1646 },
        { name: "安南區", lat: 23.0472, lon: 120.1846 },
        { name: "永康區", lat: 23.0261, lon: 120.2570 },
        { name: "歸仁區", lat: 22.9672, lon: 120.2939 },
        { name: "善化區", lat: 23.1322, lon: 120.2966 },
        { name: "新營區", lat: 23.3102, lon: 120.3167 }
      ]
    },
    {
      county: "高雄市",
      radar: "RCLY",
      districts: [
        { name: "苓雅區", lat: 22.6219, lon: 120.3125 },
        { name: "左營區", lat: 22.6889, lon: 120.2935 },
        { name: "三民區", lat: 22.6486, lon: 120.3230 },
        { name: "前鎮區", lat: 22.5896, lon: 120.3156 },
        { name: "鳳山區", lat: 22.6273, lon: 120.3566 },
        { name: "鼓山區", lat: 22.6512, lon: 120.2815 },
        { name: "楠梓區", lat: 22.7286, lon: 120.3282 },
        { name: "小港區", lat: 22.5646, lon: 120.3539 },
        { name: "岡山區", lat: 22.7960, lon: 120.2958 },
        { name: "林園區", lat: 22.5015, lon: 120.3958 }
      ]
    },
    {
      county: "屏東縣",
      radar: "RCLY",
      districts: [
        { name: "屏東市", lat: 22.6714, lon: 120.4879 },
        { name: "潮州鎮", lat: 22.5504, lon: 120.5426 },
        { name: "東港鎮", lat: 22.4651, lon: 120.4488 },
        { name: "恆春鎮", lat: 22.0038, lon: 120.7443 },
        { name: "內埔鄉", lat: 22.6122, lon: 120.5668 },
        { name: "萬丹鄉", lat: 22.5896, lon: 120.4846 }
      ]
    },
    {
      county: "宜蘭縣",
      radar: "RCSL",
      districts: [
        { name: "宜蘭市", lat: 24.7570, lon: 121.7530 },
        { name: "羅東鎮", lat: 24.6770, lon: 121.7669 },
        { name: "礁溪鄉", lat: 24.8235, lon: 121.7669 },
        { name: "頭城鎮", lat: 24.8594, lon: 121.8233 },
        { name: "蘇澳鎮", lat: 24.5947, lon: 121.8427 },
        { name: "冬山鄉", lat: 24.6341, lon: 121.7921 }
      ]
    },
    {
      county: "花蓮縣",
      radar: "TW",
      districts: [
        { name: "花蓮市", lat: 23.9872, lon: 121.6016 },
        { name: "吉安鄉", lat: 23.9682, lon: 121.5608 },
        { name: "新城鄉", lat: 24.0273, lon: 121.6048 },
        { name: "壽豐鄉", lat: 23.8698, lon: 121.5091 },
        { name: "玉里鎮", lat: 23.3365, lon: 121.3164 },
        { name: "瑞穗鄉", lat: 23.4974, lon: 121.3769 }
      ]
    },
    {
      county: "臺東縣",
      radar: "TW",
      districts: [
        { name: "臺東市", lat: 22.7583, lon: 121.1444 },
        { name: "卑南鄉", lat: 22.7850, lon: 121.1166 },
        { name: "成功鎮", lat: 23.1003, lon: 121.3792 },
        { name: "關山鎮", lat: 23.0475, lon: 121.1619 },
        { name: "池上鄉", lat: 23.1225, lon: 121.2194 },
        { name: "太麻里鄉", lat: 22.6152, lon: 121.0079 }
      ]
    },
    {
      county: "澎湖縣",
      radar: "TW",
      districts: [
        { name: "馬公市", lat: 23.5695, lon: 119.5664 },
        { name: "湖西鄉", lat: 23.5836, lon: 119.6596 },
        { name: "白沙鄉", lat: 23.6675, lon: 119.5980 },
        { name: "西嶼鄉", lat: 23.6008, lon: 119.5072 }
      ]
    },
    {
      county: "金門縣",
      radar: "TW",
      districts: [
        { name: "金城鎮", lat: 24.4322, lon: 118.3186 },
        { name: "金湖鎮", lat: 24.4426, lon: 118.4148 },
        { name: "金沙鎮", lat: 24.4879, lon: 118.4139 },
        { name: "金寧鄉", lat: 24.4567, lon: 118.3347 },
        { name: "烈嶼鄉", lat: 24.4274, lon: 118.2470 }
      ]
    },
    {
      county: "連江縣",
      radar: "TW",
      districts: [
        { name: "南竿鄉", lat: 26.1561, lon: 119.9361 },
        { name: "北竿鄉", lat: 26.2233, lon: 119.9916 },
        { name: "東引鄉", lat: 26.3694, lon: 120.4914 }
      ]
    }
  ];

  global.CWA_RADARS = CWA_RADARS;
  global.TW_LOCATIONS = TW_LOCATIONS;
})(window);
