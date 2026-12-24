/* 天氣與穿搭 SVG 圖示產生器（純 DOM API 建立，不使用 innerHTML） */

(function (global) {
  "use strict";

  var SVG_NS = "http://www.w3.org/2000/svg";

  function svgEl(tag, attrs) {
    var node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      var keys = Object.keys(attrs);
      for (var i = 0; i < keys.length; i++) {
        node.setAttribute(keys[i], String(attrs[keys[i]]));
      }
    }
    return node;
  }

  function createRoot(viewBox) {
    return svgEl("svg", {
      viewBox: viewBox || "0 0 64 64",
      fill: "none",
      role: "img",
      "aria-hidden": "true"
    });
  }

  function buildWeatherIcon(type) {
    var svg = createRoot("0 0 64 64");

    if (type === "sunny") {
      var rays = svgEl("g", { class: "wx-anim-sun", stroke: "#FBBF24", "stroke-width": "3.5", "stroke-linecap": "round" });
      var lines = [
        [32, 6, 32, 13], [32, 51, 32, 58],
        [6, 32, 13, 32], [51, 32, 58, 32],
        [13.6, 13.6, 18.5, 18.5], [45.5, 45.5, 50.4, 50.4],
        [50.4, 13.6, 45.5, 18.5], [18.5, 45.5, 13.6, 50.4]
      ];
      for (var i = 0; i < lines.length; i++) {
        rays.appendChild(svgEl("line", {
          x1: lines[i][0], y1: lines[i][1], x2: lines[i][2], y2: lines[i][3]
        }));
      }
      svg.appendChild(rays);
      svg.appendChild(svgEl("circle", { cx: 32, cy: 32, r: 13, fill: "#F59E0B", stroke: "#FDE68A", "stroke-width": "2" }));
      return svg;
    }

    if (type === "night") {
      svg.appendChild(svgEl("path", {
        d: "M42 15A18 18 0 1 0 51 43A14 14 0 1 1 42 15Z",
        fill: "#FDE68A",
        stroke: "#F59E0B",
        "stroke-width": "2",
        "stroke-linejoin": "round"
      }));
      svg.appendChild(svgEl("circle", { cx: 47, cy: 17, r: 2.2, fill: "#FDE68A" }));
      svg.appendChild(svgEl("circle", { cx: 53, cy: 26, r: 1.6, fill: "#FEF3C7" }));
      svg.appendChild(svgEl("circle", { cx: 18, cy: 16, r: 1.8, fill: "#FEF3C7" }));
      return svg;
    }

    if (type === "partly-cloudy") {
      var sunGroup = svgEl("g", { class: "wx-anim-sun" });
      sunGroup.appendChild(svgEl("circle", { cx: 24, cy: 23, r: 10, fill: "#F59E0B" }));
      svg.appendChild(sunGroup);
      var pcCloud = svgEl("g", { class: "wx-anim-cloud" });
      pcCloud.appendChild(svgEl("path", {
        d: "M21 47H47A9 9 0 0 0 48.5 29.2A12.5 12.5 0 0 0 24.4 25.5A9.5 9.5 0 0 0 21 47Z",
        fill: "#E2E8F0",
        stroke: "#94A3B8",
        "stroke-width": "2",
        "stroke-linejoin": "round"
      }));
      svg.appendChild(pcCloud);
      return svg;
    }

    if (type === "cloudy" || type === "fog") {
      var backCloud = svgEl("path", {
        d: "M15 39H42A8 8 0 0 0 43.2 23.2A11 11 0 0 0 22 20A8.5 8.5 0 0 0 15 39Z",
        fill: "#CBD5E1",
        stroke: "#94A3B8",
        "stroke-width": "1.8"
      });
      svg.appendChild(backCloud);
      var frontCloud = svgEl("g", { class: "wx-anim-cloud" });
      frontCloud.appendChild(svgEl("path", {
        d: "M21 46H49A8.5 8.5 0 0 0 50.4 29.3A11.5 11.5 0 0 0 28.4 26A9 9 0 0 0 21 46Z",
        fill: "#F1F5F9",
        stroke: "#64748B",
        "stroke-width": "2"
      }));
      svg.appendChild(frontCloud);
      if (type === "fog") {
        svg.appendChild(svgEl("line", { x1: 14, y1: 52, x2: 50, y2: 52, stroke: "#94A3B8", "stroke-width": "3", "stroke-linecap": "round" }));
        svg.appendChild(svgEl("line", { x1: 20, y1: 57, x2: 44, y2: 57, stroke: "#CBD5E1", "stroke-width": "3", "stroke-linecap": "round" }));
      }
      return svg;
    }

    if (type === "storm") {
      svg.appendChild(svgEl("path", {
        d: "M16 40H48A9 9 0 0 0 49.5 22.3A12.5 12.5 0 0 0 25.4 18.6A9.5 9.5 0 0 0 16 40Z",
        fill: "#64748B",
        stroke: "#334155",
        "stroke-width": "2"
      }));
      svg.appendChild(svgEl("polygon", {
        points: "34,34 25,47 32,47 29,59 41,43 34,43",
        fill: "#FBBF24",
        stroke: "#D97706",
        "stroke-width": "1.5",
        "stroke-linejoin": "round"
      }));
      svg.appendChild(svgEl("line", { class: "wx-anim-drop-1", x1: 20, y1: 44, x2: 17, y2: 53, stroke: "#60A5FA", "stroke-width": "2.8", "stroke-linecap": "round" }));
      svg.appendChild(svgEl("line", { class: "wx-anim-drop-2", x1: 45, y1: 44, x2: 42, y2: 53, stroke: "#60A5FA", "stroke-width": "2.8", "stroke-linecap": "round" }));
      return svg;
    }

    // rainy 或 heavy-rain
    var cloudFill = type === "heavy-rain" ? "#94A3B8" : "#CBD5E1";
    var cloudStroke = type === "heavy-rain" ? "#475569" : "#64748B";
    var rainCloud = svgEl("g", { class: "wx-anim-cloud" });
    rainCloud.appendChild(svgEl("path", {
      d: "M16 40H48A9 9 0 0 0 49.5 22.3A12.5 12.5 0 0 0 25.4 18.6A9.5 9.5 0 0 0 16 40Z",
      fill: cloudFill,
      stroke: cloudStroke,
      "stroke-width": "2"
    }));
    svg.appendChild(rainCloud);
    svg.appendChild(svgEl("line", { class: "wx-anim-drop-1", x1: 22, y1: 45, x2: 19, y2: 55, stroke: "#38BDF8", "stroke-width": "3", "stroke-linecap": "round" }));
    svg.appendChild(svgEl("line", { class: "wx-anim-drop-2", x1: 33, y1: 45, x2: 30, y2: 56, stroke: "#0EA5E9", "stroke-width": "3", "stroke-linecap": "round" }));
    svg.appendChild(svgEl("line", { class: "wx-anim-drop-3", x1: 44, y1: 45, x2: 41, y2: 55, stroke: "#38BDF8", "stroke-width": "3", "stroke-linecap": "round" }));
    return svg;
  }

  function buildOutfitIcon(type) {
    var svg = createRoot("0 0 48 48");
    var strokeMain = "#0B5E9E";

    if (type === "tshirt") {
      svg.appendChild(svgEl("path", {
        d: "M16 10L8 16L13 23L17 20V38H31V20L35 23L40 16L32 10H28A4 4 0 0 1 20 10H16Z",
        fill: "#E3F1FB",
        stroke: strokeMain,
        "stroke-width": "2.4",
        "stroke-linejoin": "round"
      }));
      return svg;
    }

    if (type === "longsleeve") {
      svg.appendChild(svgEl("path", {
        d: "M17 10L7 17L9 32L15 31L16 21V38H32V21L33 31L39 32L41 17L31 10H28A4 4 0 0 1 20 10H17Z",
        fill: "#DCEEFB",
        stroke: strokeMain,
        "stroke-width": "2.4",
        "stroke-linejoin": "round"
      }));
      return svg;
    }

    if (type === "coat") {
      svg.appendChild(svgEl("path", {
        d: "M17 9L7 17L10 34L16 33L16 39H32V33L38 34L41 17L31 9H17Z",
        fill: "#CBDCEB",
        stroke: "#102A43",
        "stroke-width": "2.4",
        "stroke-linejoin": "round"
      }));
      svg.appendChild(svgEl("line", { x1: 24, y1: 11, x2: 24, y2: 39, stroke: "#102A43", "stroke-width": "2.2" }));
      svg.appendChild(svgEl("line", { x1: 17, y1: 22, x2: 31, y2: 22, stroke: "#486581", "stroke-width": "1.8" }));
      svg.appendChild(svgEl("line", { x1: 17, y1: 30, x2: 31, y2: 30, stroke: "#486581", "stroke-width": "1.8" }));
      return svg;
    }

    if (type === "jacket") {
      svg.appendChild(svgEl("path", {
        d: "M16 10L8 17L11 33L16 32V38H32V32L37 33L40 17L32 10L24 17L16 10Z",
        fill: "#E3F1FB",
        stroke: strokeMain,
        "stroke-width": "2.4",
        "stroke-linejoin": "round"
      }));
      svg.appendChild(svgEl("line", { x1: 24, y1: 17, x2: 24, y2: 38, stroke: strokeMain, "stroke-width": "2" }));
      return svg;
    }

    if (type === "umbrella") {
      svg.appendChild(svgEl("path", {
        d: "M8 24A16 16 0 0 1 40 24H8Z",
        fill: "#BAE6FD",
        stroke: strokeMain,
        "stroke-width": "2.4",
        "stroke-linejoin": "round"
      }));
      svg.appendChild(svgEl("path", {
        d: "M24 8V36A4 4 0 0 1 16 36",
        stroke: strokeMain,
        "stroke-width": "2.4",
        "stroke-linecap": "round"
      }));
      return svg;
    }

    if (type === "sun-hat") {
      svg.appendChild(svgEl("circle", { cx: 24, cy: 20, r: 9, fill: "#FDE68A", stroke: "#B45309", "stroke-width": "2.2" }));
      svg.appendChild(svgEl("path", {
        d: "M10 31C10 24 16 20 24 20C32 20 38 24 38 31H10Z",
        fill: "#FFFBEB",
        stroke: "#B45309",
        "stroke-width": "2.2",
        "stroke-linejoin": "round"
      }));
      svg.appendChild(svgEl("line", { x1: 6, y1: 31, x2: 42, y2: 31, stroke: "#B45309", "stroke-width": "2.6", "stroke-linecap": "round" }));
      return svg;
    }

    if (type === "wind") {
      svg.appendChild(svgEl("path", {
        d: "M8 18H31A4.5 4.5 0 1 0 26.5 13.5",
        stroke: strokeMain,
        "stroke-width": "2.6",
        "stroke-linecap": "round"
      }));
      svg.appendChild(svgEl("path", {
        d: "M8 26H36A4.5 4.5 0 1 1 31.5 30.5",
        stroke: strokeMain,
        "stroke-width": "2.6",
        "stroke-linecap": "round"
      }));
      svg.appendChild(svgEl("line", { x1: 10, y1: 34, x2: 24, y2: 34, stroke: "#486581", "stroke-width": "2.4", "stroke-linecap": "round" }));
      return svg;
    }

    if (type === "thermometer-cold" || type === "thermometer-mild" || type === "thermometer-hot") {
      var bulbFill = type === "thermometer-cold" ? "#38BDF8" : (type === "thermometer-hot" ? "#F97316" : "#22C55E");
      var stemStroke = type === "thermometer-cold" ? "#0369A1" : (type === "thermometer-hot" ? "#C2410C" : "#15803D");
      var levelY = type === "thermometer-cold" ? 26 : (type === "thermometer-hot" ? 13 : 20);
      svg.appendChild(svgEl("path", {
        d: "M20 11A4 4 0 0 1 28 11V28.3A7.5 7.5 0 1 1 20 28.3V11Z",
        fill: "#FFFFFF",
        stroke: stemStroke,
        "stroke-width": "2.4",
        "stroke-linejoin": "round"
      }));
      svg.appendChild(svgEl("line", {
        x1: 24, y1: levelY, x2: 24, y2: 34,
        stroke: bulbFill,
        "stroke-width": "4",
        "stroke-linecap": "round"
      }));
      svg.appendChild(svgEl("circle", { cx: 24, cy: 34.5, r: 4.5, fill: bulbFill }));
      return svg;
    }

    if (type === "rain-check") {
      svg.appendChild(svgEl("path", {
        d: "M13 28H35A6.5 6.5 0 0 0 36 15.2A9 9 0 0 0 18.6 12.6A6.8 6.8 0 0 0 13 28Z",
        fill: "#BAE6FD",
        stroke: strokeMain,
        "stroke-width": "2.2"
      }));
      svg.appendChild(svgEl("line", { x1: 18, y1: 32, x2: 16, y2: 39, stroke: strokeMain, "stroke-width": "2.6", "stroke-linecap": "round" }));
      svg.appendChild(svgEl("line", { x1: 25, y1: 32, x2: 23, y2: 40, stroke: strokeMain, "stroke-width": "2.6", "stroke-linecap": "round" }));
      svg.appendChild(svgEl("line", { x1: 32, y1: 32, x2: 30, y2: 39, stroke: strokeMain, "stroke-width": "2.6", "stroke-linecap": "round" }));
      return svg;
    }

    // no-rain / 舒適太陽圖示
    svg.appendChild(svgEl("circle", { cx: 24, cy: 24, r: 9, fill: "#FDE68A", stroke: "#B45309", "stroke-width": "2.2" }));
    var sunRays = [
      [24, 7, 24, 11], [24, 37, 24, 41],
      [7, 24, 11, 24], [37, 24, 41, 24],
      [12, 12, 15, 15], [33, 33, 36, 36],
      [36, 12, 33, 15], [15, 33, 12, 36]
    ];
    for (var j = 0; j < sunRays.length; j++) {
      svg.appendChild(svgEl("line", {
        x1: sunRays[j][0], y1: sunRays[j][1], x2: sunRays[j][2], y2: sunRays[j][3],
        stroke: "#D97706", "stroke-width": "2.4", "stroke-linecap": "round"
      }));
    }
    return svg;
  }

  function renderIconInto(container, builder, type) {
    if (!container) {
      return;
    }
    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }
    container.appendChild(builder(type));
  }

  global.WeatherIcons = {
    renderWeather: function (container, type) {
      renderIconInto(container, buildWeatherIcon, type);
    },
    renderOutfit: function (container, type) {
      renderIconInto(container, buildOutfitIcon, type);
    }
  };
})(window);
