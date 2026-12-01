import { heroui } from "@heroui/react";

export default heroui({
  defaultTheme: "dark",
  defaultExtendTheme: "dark",
  layout: {
    radius: {
      small: "6px",
      medium: "8px",
      large: "12px",
    },
    disabledOpacity: 0.5,
  },
  themes: {
    dark: {
      colors: {
        background: "#161616",
        foreground: "#ededed",
        content1: "#1e1e1e",
        content2: "#262626",
        content3: "#2c2c2c",
        content4: "#333333",
        divider: "#333333",
        focus: "#de6161",
        default: {
          50: "#1a1a1a",
          100: "#262626",
          200: "#333333",
          300: "#444444",
          400: "#666666",
          500: "#999999",
          600: "#b3b3b3",
          700: "#cccccc",
          800: "#e0e0e0",
          900: "#ededed",
          DEFAULT: "#333333",
          foreground: "#ededed",
        },
        primary: {
          50: "#2a1515",
          100: "#4a2222",
          200: "#7a3535",
          300: "#a94747",
          400: "#c85454",
          500: "#de6161",
          600: "#e58383",
          700: "#eca5a5",
          800: "#f3c8c8",
          900: "#faeaea",
          DEFAULT: "#de6161",
          foreground: "#161616",
        },
        success: {
          DEFAULT: "#4caf6a",
          foreground: "#161616",
        },
        danger: {
          DEFAULT: "#e05252",
          foreground: "#ffffff",
        },
      },
    },
  },
});
