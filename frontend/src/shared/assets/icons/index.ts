import caretDown from "./CaretDown.svg";
import caretRight from "./CaretRight.svg";
import check from "./Check.svg";
import close from "./close.svg";
import day from "./day.svg";
import dotsThreeVertical from "./DotsThreeVertical.svg";
import evening from "./evening.svg";
import funnel from "./Funnel.svg";
import highDefinition from "./HighDefinition.svg";
import iconButton from "./icon-button.svg";
import iconButtonAlt from "./icon-button-alt.svg";
import magnifyingGlassSmall from "./MagnifyingGlassSmall.svg";
import mapPin from "./MapPin.svg";
import mapTrifold from "./MapTrifold.svg";
import morning from "./morning.svg";
import night from "./night.svg";
import signOut from "./SignOut.svg";
import timer from "./Timer.svg";
import upload from "./upload.svg";
import video from "./Video.svg";
import videoCard from "./Video_card.svg";
import xCircle from "./XCircle.svg";

export const ICONS = {
  caretDown,
  caretRight,
  check,
  close,
  day,
  dotsThreeVertical,
  evening,
  funnel,
  highDefinition,
  iconButton,
  iconButtonAlt,
  magnifyingGlassSmall,
  mapPin,
  mapTrifold,
  morning,
  night,
  signOut,
  timer,
  upload,
  video,
  videoCard,
  xCircle,
} as const;

export type IconName = keyof typeof ICONS;
