import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        // Couleurs exactes extraites de la maquette Figma
        primary: {
          DEFAULT: "#1b76ff",
          dark: "#245bc0",
          light: "#5c9cff",
        },
        // Couleurs de fond
        background: {
          DEFAULT: "#f5f7fa",
          card: "#ffffff",
        },
        // Couleurs de texte exactes de Figma
        text: {
          primary: "#3d3d3d",
          secondary: "#686868",
          tertiary: "#646464",
          muted: "#718ebf",
          onPrimary: "#f5ecec", // Couleur du texte sur bouton actif
          active: "#1B76FF",
        },
        // Couleurs de bordure exactes
        border: {
          DEFAULT: "#b5b5b5",
          light: "#f3f3f5",
          muted: "#dad8d8",
        },
        // Couleurs pour les graphiques (exactes de Figma)
        chart: {
          yellow: "#f8bd00",
          orange: "#ff8a58",
          blue: "#499bff",
        },
        // Dark mode colors
        dark: {
          background: "#1a1a1a",
          card: "#2a2a2a",
          text: "#ffffff",
        }
      },
      fontFamily: {
        'sf-ui': ['SF UI Display', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'],
        'sf': ['SF Pro Display', 'system-ui', 'sans-serif'],
        'poppins': ['Poppins', 'sans-serif'],
        'nunito': ['Nunito Sans', 'sans-serif'],
        'sans': ['SF UI Display', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'],
      },
      fontSize: {
        '2xs': ['10px', '12px'],
        'xs': ['12px', '14.32px'],
        'sm': ['14px', '16.71px'],
        'base': ['16px', '19.2px'],
        'lg': ['18px', '27px'],
        'xl': ['20px', '24px'],
        '2xl': ['24px', '36px'],
        '3xl': ['28px', '33.6px'],
      },
      spacing: {
        '18': '4.5rem',
        '88': '22rem',
        '128': '32rem',
      },
      borderRadius: {
        'xl': '16px',
      },
      boxShadow: {
        'card': '0 1px 3px 0 rgba(0, 0, 0, 0.12), 0 1px 2px 0 rgba(0, 0, 0, 0.08)',
        'card-hover': '0 4px 6px -1px rgba(0, 0, 0, 0.12), 0 2px 4px -1px rgba(0, 0, 0, 0.08)',
        'sidebar': '2px 0 4px 0 rgba(0, 0, 0, 0.05)',
      },
      animation: {
        'fade-in': 'fadeIn 0.5s ease-in-out',
        'slide-in': 'slideIn 0.3s ease-out',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideIn: {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(0)' },
        },
      },
    },
  },
  plugins: [],
};

export default config;
