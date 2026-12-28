import { Link } from "react-router-dom";
import React from "react";
import Logo from "../common/Logo";

const widgetMenus = [
  {
    id: "5",
    title: "Getting started",
    menus: [
      { href: "#", label: "Release Notes" },
      { href: "#", label: "Upgrade Guide" },
      { href: "#", label: "Browser Support" },
      { href: "#", label: "Dark Mode" },
    ],
  },
  {
    id: "1",
    title: "Explore",
    menus: [
      { href: "#", label: "Prototyping" },
      { href: "#", label: "Design systems" },
      { href: "#", label: "Pricing" },
      { href: "#", label: "Security" },
    ],
  },
  {
    id: "2",
    title: "Resources",
    menus: [
      { href: "#", label: "Best practices" },
      { href: "#", label: "Support" },
      { href: "#", label: "Developers" },
      { href: "#", label: "Learn design" },
    ],
  },
  {
    id: "4",
    title: "Community",
    menus: [
      { href: "#", label: "Discussion Forums" },
      { href: "#", label: "Code of Conduct" },
      { href: "#", label: "Contributing" },
      { href: "#", label: "API Reference" },
    ],
  },
];

const socials = [
  {
    name: "Facebook",
    icon: (
      <svg className="w-5 h-auto shrink-0" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="12" fill="#1877F2" />
        <path d="M13.1 7.5H15V5h-2.2C10.7 5 9.6 6.3 9.6 8.4V10H8v2.7h1.6V19h2.9v-6.3h2.2l.4-2.7h-2.6V8.7c0-.8.2-1.2 1.1-1.2Z" fill="white" />
      </svg>
    ),
    href: "#",
  },
  {
    name: "Youtube",
    icon: (
      <svg className="w-5 h-auto shrink-0" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="12" fill="#FF0000" />
        <path d="M9.5 8.8V15.2L15.2 12L9.5 8.8Z" fill="white" />
      </svg>
    ),
    href: "#",
  },
  {
    name: "Telegram",
    icon: (
      <svg className="w-5 h-auto shrink-0" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="12" fill="#2CA5E0" />
        <path d="M17.3 7.6L15.7 16.2C15.6 16.9 15.2 17.1 14.6 16.8L11.8 14.7L10.4 16.1C10.2 16.3 10.1 16.4 9.9 16.4L10.1 13.5L15.4 8.7C15.6 8.5 15.3 8.4 15 8.6L8.4 12.8L5.6 11.9C5 11.7 5 11.3 5.7 11L16.5 6.8C17 6.6 17.5 6.9 17.3 7.6Z" fill="white" />
      </svg>
    ),
    href: "#",
  },
  {
    name: "Twitter",
    icon: (
      <svg className="w-5 h-auto shrink-0" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="12" fill="#1DA1F2" />
        <path d="M18.2 8.1c-.5.2-1.1.4-1.7.5.6-.4 1.1-1 1.3-1.6-.6.3-1.2.6-1.9.7-.5-.6-1.3-.9-2.1-.9-1.6 0-2.9 1.3-2.9 2.9 0 .2 0 .4.1.7-2.4-.1-4.6-1.3-6-3-.2.4-.4.9-.4 1.5 0 1 .5 1.9 1.3 2.4-.5 0-.9-.1-1.3-.4v.1c0 1.4 1 2.6 2.3 2.8-.2.1-.5.1-.8.1-.2 0-.4 0-.6-.1.4 1.1 1.4 2 2.7 2-1 .8-2.3 1.3-3.6 1.3-.2 0-.5 0-.7-.1 1.3.8 2.8 1.3 4.4 1.3 5.3 0 8.2-4.4 8.2-8.2v-.4c.6-.4 1.1-1 1.5-1.6z" fill="white" />
      </svg>
    ),
    href: "#",
  },
];

export default function Footer() {
  return (
    <footer className="relative border-t border-neutral-200 dark:border-neutral-700 py-20 lg:pt-28 lg:pb-24 bg-neutral-50 dark:bg-neutral-900/50">
      <div className="container mx-auto px-4 sm:px-8 text-left grid grid-cols-2 gap-x-5 gap-y-10 sm:gap-x-8 md:grid-cols-4 lg:grid-cols-5 lg:gap-x-10">
        
        {/* Column 1: Logo and Socials */}
        <div className="col-span-2 grid grid-cols-4 gap-5 md:col-span-4 lg:flex lg:flex-col lg:col-span-1">
          <div className="col-span-2 md:col-span-1">
            <Link to="/" aria-label="Eco home" className="flex shrink-0 text-neutral-950 dark:text-neutral-50">
              <Logo />
          </Link>
          </div>
          <div className="col-span-2 flex items-center md:col-span-3">
            <div className="flex flex-col gap-y-3">
              {socials.map((item, index) => (
                <a
                  key={index}
                  href={item.href}
                  target="_blank"
                  className="flex items-center gap-x-2 text-neutral-700 hover:text-black dark:text-neutral-300 dark:hover:text-white"
                  style={{ fontFamily: 'Poppins, "Poppins Fallback", sans-serif' }}
                >
                  {item.icon}
                  <span className="text-sm/6">{item.name}</span>
                </a>
              ))}
            </div>
          </div>
        </div>

        {/* Widget Columns */}
        {widgetMenus.map((widget) => (
          <div key={widget.id} className="text-sm">
            <h2 className="text-sm font-semibold text-neutral-700 dark:text-neutral-200" style={{ fontFamily: 'Poppins, "Poppins Fallback", sans-serif' }}>
              {widget.title}
            </h2>
            <ul className="mt-5 space-y-4">
              {widget.menus.map((item, index) => (
                <li key={index}>
                  <a
                    key={index}
                    className="text-neutral-6000 dark:text-neutral-300 hover:text-black dark:hover:text-white transition-colors"
                    href={item.href}
                    style={{ fontFamily: 'Poppins, "Poppins Fallback", sans-serif' }}
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </footer>
  );
}
