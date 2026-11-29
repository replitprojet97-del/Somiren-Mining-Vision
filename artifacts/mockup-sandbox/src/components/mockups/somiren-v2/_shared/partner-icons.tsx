import type { ImgHTMLAttributes, ReactElement } from "react";

type IconProps = ImgHTMLAttributes<HTMLImageElement>;
export type IconType = (props: IconProps) => ReactElement;

const icon = (filename: string): IconType => props => (
  <img
    {...props}
    src={`${import.meta.env.BASE_URL}images/somiren-v2/partners/${filename}.svg`}
    alt=""
    aria-hidden="true"
  />
);

export const SiCaterpillar = icon("caterpillar");
export const SiHyundai = icon("hyundai");
export const SiMitsubishi = icon("mitsubishi");
export const SiSamsung = icon("samsung");
export const SiVolvo = icon("volvo");
export const SiScania = icon("scania");
export const SiJcb = icon("jcb");
export const SiSiemens = icon("siemens");
export const SiAbb = icon("abb");
export const SiToyota = icon("toyota");
export const SiHsbc = icon("hsbc");
export const SiBarclays = icon("barclays");
export const SiDeutschebank = icon("deutsche-bank");
export const SiGoldmansachs = icon("goldman-sachs");
export const SiGeneralelectric = icon("ge-aerospace");
