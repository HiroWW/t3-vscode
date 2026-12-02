import type { ProviderBrand } from "../../shared/usage";
import { providerIcons } from "../../shared/providerIcons";
// Original mark from https://antigravity.google/assets/image/antigravity-logo.png.
import antigravityLogo from "../assets/antigravity.png?inline";
export function ProviderIcon({ brand }: { readonly brand: ProviderBrand }) {
  if (brand === "antigravity") return <img className="provider-icon" src={antigravityLogo} alt="" aria-hidden="true" />;
  const icon = providerIcons[brand];
  return <svg className={`provider-icon provider-icon-${brand}`} viewBox={icon.viewBox} fill="currentColor" aria-hidden="true"><path d={icon.path} fillRule="evenodd" /></svg>;
}
