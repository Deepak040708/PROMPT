import React from 'react';

/**
 * Custom PromptCraft brand mark: an editorial fountain-pen nib in primary teal
 * with a warm terracotta ink breather spark.
 */
export default function LogoMark({ className = 'w-5 h-5' }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Nib Collar */}
      <path
        d="M19.5 5.5L26.5 12.5L23.5 15.5L16.5 8.5L19.5 5.5Z"
        className="fill-craft-primary/20 stroke-craft-primary"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Fountain Nib Body */}
      <path
        d="M16.5 8.5L23.5 15.5L19.2 22.8L6 26L9.2 12.8L16.5 8.5Z"
        className="fill-craft-primary/10 stroke-craft-primary"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Precision Nib Slit */}
      <path
        d="M6.3 25.7L13.5 18.5"
        className="stroke-craft-primary"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      {/* Warm Terracotta Breather Dot */}
      <circle
        cx="14.5"
        cy="17.5"
        r="2"
        className="fill-craft-accent"
      />
    </svg>
  );
}
