/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,jsx,ts,tsx}',
    '../../packages/auth/src/**/*.{js,jsx}',
  ],
  theme: {
    extend: {
      colors: {
        primary: 'rgb(var(--color-primary) / <alpha-value>)',
        dark:    'rgb(var(--color-dark)    / <alpha-value>)',
        base:    'rgb(var(--color-base)    / <alpha-value>)',
        muted:   'rgb(var(--color-muted)   / <alpha-value>)',
        soft:    'rgb(var(--color-soft)    / <alpha-value>)',
        accent:  'rgb(var(--color-accent)  / <alpha-value>)',
        'on-primary': 'rgb(var(--color-on-primary) / <alpha-value>)',
        // signalétique
        'danger': 'rgb(var(--c-danger) / <alpha-value>)',
        'danger-strong': 'rgb(var(--c-danger-strong) / <alpha-value>)',
        'success': 'rgb(var(--c-success) / <alpha-value>)',
        'warn': 'rgb(var(--c-warn) / <alpha-value>)',
        'warn-deep': 'rgb(var(--c-warn-deep) / <alpha-value>)',
        'shared': 'rgb(var(--c-shared) / <alpha-value>)',
        surface:       'var(--c-surface)',
        elevated:      'var(--c-elevated)',
        line:          'var(--c-line)',
        'line-strong': 'var(--c-line-strong)',
        scrim:         'var(--c-scrim)',
      },
      fontFamily: {
        sans: ['var(--font-sans)'],
      },
      transitionTimingFunction: {
        app: 'var(--ease-app)',
      },
      minHeight: {
        'touch': '44px',
      },
      minWidth: {
        'touch': '44px',
      },
    },
  },
  plugins: [],
}
