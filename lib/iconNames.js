// lib/iconNames.js — the ONLY drawings the AI is allowed to choose from.
// Why a fixed list: if the AI could send drawing code (SVG), a prompt-injection attack could
// smuggle in a script. Instead the AI just picks NAMES, we reject any name not on this list,
// and the browser draws the matching icon itself. (Used by both server and browser code.)
export const ICON_NAMES = [
  "lightbulb", "brain", "book-open", "graduation-cap", "pencil", "notebook-pen", "school", "library",
  "microscope", "flask-conical", "test-tube", "atom", "dna", "orbit", "magnet", "telescope",
  "leaf", "sprout", "tree-pine", "flower", "sun", "moon", "cloud", "cloud-rain",
  "droplet", "droplets", "waves", "snowflake", "flame", "thermometer", "wind", "mountain",
  "globe", "earth", "map", "compass", "bug", "fish", "bird", "rabbit",
  "paw-print", "heart-pulse", "heart", "activity", "bone", "pill", "stethoscope", "syringe",
  "hospital", "apple", "egg", "calculator", "sigma", "percent", "pi", "infinity",
  "chart-line", "chart-bar", "chart-pie", "trending-up", "trending-down", "scale", "ruler", "triangle",
  "circle", "square", "shapes", "cpu", "code", "terminal", "database", "server",
  "laptop", "smartphone", "wifi", "network", "binary", "bot", "cog", "settings",
  "wrench", "hammer", "dollar-sign", "coins", "banknote", "piggy-bank", "wallet", "shopping-cart",
  "store", "building", "factory", "briefcase", "handshake", "landmark", "users", "user",
  "user-round", "baby", "person-standing", "speech", "messages-square", "megaphone", "vote", "gavel",
  "shield", "flag", "crown", "clock", "hourglass", "calendar", "history", "rocket",
  "car", "plane", "ship", "train", "truck", "bike", "anchor", "zap",
  "battery-charging", "plug", "lamp", "eye", "ear", "hand", "footprints", "music",
  "palette", "camera", "film", "arrow-right", "arrow-down", "arrow-up-right", "refresh-cw", "repeat",
  "split", "merge", "git-branch", "layers", "puzzle", "target", "key", "lock",
  "search", "check", "x", "circle-help", "triangle-alert", "star", "trophy", "sparkles",
];
