import { formatMoney } from "@/lib/money";
import type { Currency } from "@/lib/settings";

type Input = { label: string; name: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>;
export const Field = ({ label, name, hint, ...props }: Input) => (
  <label>{label}<input name={name} maxLength={200} {...props} />{hint && <small>{hint}</small>}</label>
);
export const Area = ({ label, name, ...props }: { label: string; name: string } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <label>{label}<textarea name={name} rows={3} maxLength={1000} {...props} /></label>
);
type Option = readonly [string | number, string];
export const Select = ({ label, name, options, empty, ...props }: { label: string; name: string; options: readonly Option[]; empty?: string } & React.SelectHTMLAttributes<HTMLSelectElement>) => (
  <label>{label}<select name={name} {...props}>{empty !== undefined && <option value="">{empty}</option>}{options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}</select></label>
);
export const Check = ({ label, name, ...props }: { label: React.ReactNode; name: string } & React.InputHTMLAttributes<HTMLInputElement>) => (
  <label className="check"><input type="checkbox" name={name} {...props} /><span>{label}</span></label>
);
export const currencyOptions = (list: Currency[]) => list.map((c) => [c.code, `${c.name} (${c.code})`] as const);
export const entries = <T extends string>(o: Record<T, string>) => Object.entries(o) as [T, string][];
export const Badge = ({ status, children }: { status: string; children: React.ReactNode }) => <span className={`badge badge-${status}`}>{children}</span>;
export const Money = ({ value, currency }: { value: number; currency: string }) => <span className="money">{formatMoney(value, currency)}</span>;
