"use client";

import { useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { FILTER_ALL } from "@/components/ui/FilterPill";

export function ClientFilterCombobox({
  clients,
  value,
  onChange,
}: {
  clients: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  const t = useTranslations("jobs.table");
  const [open, setOpen] = useState(false);

  function choose(next: string) {
    onChange(next);
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          role="combobox"
          aria-expanded={open}
          className={cn(
            "h-9 max-w-56 justify-between gap-2 rounded-full border-transparent bg-soft-kraft px-3.5 shadow-none hover:bg-row-wash",
            value !== FILTER_ALL && "bg-sage-wash",
          )}
        >
          <span className="truncate text-[13px]">
            <span className="text-soft-ink">{t("clientFilterLabel")}</span>{" "}
            <span className="font-medium text-near-ink">{value === FILTER_ALL ? t("allClients") : value}</span>
          </span>
          <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-0">
        <Command>
          <CommandInput placeholder={t("searchClients")} />
          <CommandList>
            <CommandEmpty>{t("noClientsFound")}</CommandEmpty>
            <CommandGroup>
              <CommandItem value={FILTER_ALL} onSelect={() => choose(FILTER_ALL)}>
                <Check className={cn("size-4", value === FILTER_ALL ? "opacity-100" : "opacity-0")} />
                {t("allClients")}
              </CommandItem>
              {clients.map((client) => (
                <CommandItem key={client} value={client} onSelect={() => choose(client)}>
                  <Check className={cn("size-4", value === client ? "opacity-100" : "opacity-0")} />
                  {client}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
