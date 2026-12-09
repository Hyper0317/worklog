import type { Config } from "tailwindcss";

// 视觉 token 与雯小店网页版一致（iOS 风格）
export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "#007AFF",
          light: "#4DA2FF",
          dark: "#0051D5",
          50: "#F0F7FF",
          100: "#E3F0FF",
          200: "#CCE4FF",
        },
        ink: {
          DEFAULT: "#1D1D1F",
          secondary: "#86868B",
          light: "#AEAEB2",
        },
        canvas: "#FAF9F6",
        card: "#FFFEFB",
        line: "rgba(0,0,0,0.06)",
        success: { DEFAULT: "#34C759", soft: "#E8F8ED", dark: "#2BB24C" },
        danger: { DEFAULT: "#FF3B30", soft: "#FFEBE8", dark: "#D70015" },
        warning: { DEFAULT: "#FF9500", soft: "#FFF4E6", dark: "#E67E00" },
      },
      borderRadius: {
        card: "20px",
        panel: "14px",
        control: "10px",
      },
      boxShadow: {
        soft: "0 1px 3px rgba(0,0,0,0.04), 0 1px 2px rgba(0,0,0,0.03)",
        panel: "0 4px 16px rgba(0,0,0,0.06), 0 2px 8px rgba(0,0,0,0.04)",
        float: "0 12px 40px rgba(0,0,0,0.12), 0 4px 16px rgba(0,0,0,0.06)",
      },
      fontFamily: {
        sans: [
          "-apple-system", "BlinkMacSystemFont", "SF Pro Display", "Segoe UI",
          "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "sans-serif",
        ],
      },
      keyframes: {
        modalUp: {
          "0%": { transform: "translateY(20px) scale(0.97)", opacity: "0" },
          "100%": { transform: "translateY(0) scale(1)", opacity: "1" },
        },
        fadeIn: { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
        toastIn: {
          "0%": { transform: "translate(-50%, -20px)", opacity: "0" },
          "100%": { transform: "translate(-50%, 0)", opacity: "1" },
        },
        drawerIn: {
          "0%": { transform: "translate3d(100%, 0, 0)" },
          "100%": { transform: "translate3d(0, 0, 0)" },
        },
      },
      animation: {
        "modal-up": "modalUp 0.3s cubic-bezier(0.32,0.72,0,1)",
        "fade-in": "fadeIn 0.2s ease",
        "toast-in": "toastIn 0.35s cubic-bezier(0.32,0.72,0,1)",
        "drawer-in": "drawerIn 0.32s cubic-bezier(0.32,0.72,0,1) both",
      },
    },
  },
  plugins: [],
} satisfies Config;
