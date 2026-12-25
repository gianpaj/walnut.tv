"use client";

import { useRef, useState } from "react";
import { usePathname } from "next/navigation";

import { NavigationLink } from "@/components/providers/NavigationProvider";
import { channelLabel, channels } from "@/lib/data";
import { cn, isActiveChannel } from "@/lib/utils";

import Logo from "./Logo";

/**
 * The legacy navbar: logo and plain category links. Phones in portrait get the
 * same links in a dropdown under a button naming the current category.
 */
const Header = () => {
  const pathname = usePathname();
  // Remember where the menu was opened, so any navigation (logo, Back,
  // choosing a video) closes it without an effect. Both paths count: Next
  // applies a video's replaceState to usePathname in a later transition, and
  // misses one made before its router mounts.
  const [openedOn, setOpenedOn] = useState<string[]>([]);
  // Forget those paths once the router leaves them, or returning to one would
  // open the menu again.
  if (openedOn.length > 0 && pathname !== openedOn[0]) {
    setOpenedOn(pathname === openedOn[1] ? [pathname] : []);
  }
  const open = openedOn.includes(pathname);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const current = channels.find((channel) => isActiveChannel(pathname, channel.title));

  const links = channels.map((channel) => (
    <li key={channel.title}>
      <NavigationLink
        href={`/${channel.title}`}
        label={channelLabel(channel)}
        onClick={() => setOpenedOn([])}
        className={cn(
          "block px-[14px] py-[15px] font-semibold uppercase leading-5 hover:text-white max-[992px]:px-1.5 max-[992px]:py-2.5 max-[992px]:text-xs/5",
          current === channel ? "text-white" : "text-negative",
        )}
      >
        {channel.title}
      </NavigationLink>
    </li>
  ));

  return (
    <header className="shrink-0 bg-navbar-background px-5 min-[993px]:px-[30px]">
      <div className="flex min-h-[50px] items-center justify-center">
        <Logo />
        <div
          className="flex w-[86px] flex-col items-center min-[993px]:hidden landscape:hidden"
          onKeyDown={(event) => {
            if (event.key !== "Escape" || !open) return;
            setOpenedOn([]);
            toggleRef.current?.focus();
          }}
        >
          <button
            ref={toggleRef}
            type="button"
            aria-expanded={open}
            aria-controls="category-menu"
            onClick={() => setOpenedOn(open ? [] : [pathname, window.location.pathname])}
            className="my-2 rounded border border-[#333] px-2.5 py-[9px] uppercase text-white hover:bg-[#333] focus:bg-[#333]"
          >
            <span className="sr-only">Category </span>
            {current?.title ?? "channels"}
          </button>
          {/* Always rendered so the button's aria-controls points at it. */}
          <ul
            id="category-menu"
            hidden={!open}
            className="border-t border-[#101010] py-[7.5px] shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]"
          >
            {links}
          </ul>
        </div>
        <ul className="flex items-center max-[992px]:portrait:hidden">{links}</ul>
      </div>
    </header>
  );
};

export default Header;
