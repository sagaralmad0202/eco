import { useEffect, useRef, useState } from "react";
import { Switch } from "@headlessui/react";
import toast from "react-hot-toast";
import { useLocation } from "react-router-dom";
import { useApiRequest } from "../../hooks/useApiRequest";
import notificationApi from "../../services/notificationApi";

function Toggle({ label, hint, checked, disabled, onChange }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <div>
        <p className="text-sm/5 font-medium text-fg">{label}</p>
        <p className="mt-0.5 text-xs/[17px] text-fg-tertiary">{hint}</p>
      </div>
      <Switch
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        aria-label={label}
        className="group relative h-7 w-12 shrink-0 cursor-pointer rounded-full bg-line-control transition-colors before:absolute before:-inset-2 data-checked:bg-action data-disabled:cursor-default data-disabled:opacity-50"
      >
        <span className="absolute top-1 left-1 size-5 rounded-full bg-white transition-transform group-data-checked:translate-x-5 dark:bg-neutral-900" />
      </Switch>
    </div>
  );
}

/** What to be told about, in the shop and by email. Saved as soon as it is switched. */
export default function NotificationPreferences() {
  const { data: saved, error, retry, mutate } = useApiRequest("notification-preferences", () =>
    notificationApi.getPreferences(),
  );
  const [busy, setBusy] = useState(false);
  const box = useRef(null);
  const { hash } = useLocation();
  const ready = Boolean(saved);
  useEffect(() => {
    if (ready && hash === "#settings") box.current?.scrollIntoView({ block: "start" });
  }, [ready, hash]);

  const save = async (changes, shown) => {
    setBusy(true);
    mutate(shown);
    try {
      mutate(await notificationApi.updatePreferences(changes));
    } catch {
      mutate(saved);
      toast.error("Couldn’t save your settings. Try again.", { id: "notification" });
    }
    setBusy(false);
  };
  const setMain = (channel) => (on) => save({ [channel]: on }, { ...saved, [channel]: on });
  const setOne = (id, channel) => (event) => {
    const on = event.target.checked;
    save(
      { categories: [{ id, [channel]: on }] },
      { ...saved, categories: saved.categories.map((c) => (c.id === id ? { ...c, [channel]: on } : c)) },
    );
  };

  return (
    <section ref={box} aria-label="Notification settings" className="mt-14 scroll-mt-28 text-left">
      <h2 className="text-xl/7 font-semibold tracking-[-0.25px] text-fg">Notification settings</h2>
      {error ? (
        <div role="alert" className="mt-4 text-sm/6 text-fg-secondary">
          Couldn’t load your settings.{" "}
          <button type="button" onClick={retry} className="cursor-pointer font-medium text-fg underline underline-offset-4">
            Try again
          </button>
        </div>
      ) : !saved ? (
        <div role="status" className="mt-4 animate-pulse space-y-3">
          <span className="sr-only">Loading</span>
          <div className="h-11 rounded bg-surface-muted" />
          <div className="h-11 rounded bg-surface-muted" />
          <div className="h-32 rounded bg-surface-muted" />
        </div>
      ) : (
        <div className="mt-3 max-w-xl">
          <Toggle
            label="In the shop"
            hint="On the bell, as soon as something happens"
            checked={saved.inApp}
            disabled={busy}
            onChange={setMain("inApp")}
          />
          <Toggle
            label="By email"
            hint={saved.emailVerified ? "To the address you sign in with" : "Confirm your email address first"}
            checked={saved.email && saved.emailVerified}
            disabled={busy || !saved.emailVerified}
            onChange={setMain("email")}
          />
          <table className="mt-4 w-full">
            <thead>
              <tr className="text-xs text-fg-tertiary">
                <th scope="col" className="py-2 text-left font-normal">
                  Tell me about
                </th>
                <th scope="col" className="w-16 text-center font-normal">
                  Shop
                </th>
                <th scope="col" className="w-16 text-center font-normal">
                  Email
                </th>
              </tr>
            </thead>
            <tbody>
              {saved.categories.map((c) => (
                <tr key={c.id} className="border-t border-line">
                  <th scope="row" className="py-3 pr-3 text-left font-normal">
                    <span className="block text-sm/5 font-medium text-fg">{c.label}</span>
                    <span className="block text-xs/[17px] text-fg-tertiary">{c.hint}</span>
                  </th>
                  {["inApp", "email"].map((channel) => (
                    <td key={channel}>
                      <label className="grid h-11 cursor-pointer place-items-center has-disabled:cursor-default">
                        <input
                          type="checkbox"
                          className="size-5 cursor-pointer accent-action disabled:cursor-default disabled:opacity-40"
                          aria-label={`${c.label}: ${channel === "inApp" ? "in the shop" : "by email"}`}
                          checked={c[channel] && (c.locked || saved[channel])}
                          disabled={
                            busy || c.locked || !saved[channel] || (channel === "email" && !saved.emailVerified)
                          }
                          onChange={setOne(c.id, channel)}
                        />
                      </label>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
