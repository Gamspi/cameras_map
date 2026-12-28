import arrowCounterClockwise from "./ArrowCounterClockwise.svg";
import caretDown from "./CaretDown.svg";
import caretLeft from "./CaretLeft.svg";
import caretRight from "./CaretRight.svg";
import caretRightDark from "./CaretRightDark.svg";
import caretRightSm from "./CaretRightSm.svg";
import caretUp from "./CaretUp.svg";
import check from "./Check.svg";
import clockCountdown from "./ClockCountdown.svg";
import close from "./close.svg";
import day from "./day.svg";
import dotsThreeVertical from "./DotsThreeVertical.svg";
import evening from "./evening.svg";
import funnel from "./Funnel.svg";
import hash from "./Hash.svg";
import highDefinition from "./HighDefinition.svg";
import iconButton from "./icon-button.svg";
import iconButtonAlt from "./icon-button-alt.svg";
import magnifyingGlassSmall from "./MagnifyingGlassSmall.svg";
import mapPin from "./MapPin.svg";
import mapTrifold from "./MapTrifold.svg";
import morning from "./morning.svg";
import night from "./night.svg";
import securityCamera from "./SecurityCamera.svg";
import signOut from "./SignOut.svg";
import timer from "./Timer.svg";
import upload from "./upload.svg";
import user from "./User.svg";
import video from "./Video.svg";
import videoCamera from "./VideoCamera.svg";
import videoCard from "./Video_card.svg";
import warning from "./Warning.svg";
import xCircle from "./XCircle.svg";

export const ICONS = {
  arrowCounterClockwise,
  caretDown,
  caretLeft,
  caretRight,
  caretRightDark,
  caretRightSm,
  caretUp,
  check,
  clockCountdown,
  close,
  day,
  dotsThreeVertical,
  evening,
  funnel,
  hash,
  highDefinition,
  iconButton,
  iconButtonAlt,
  magnifyingGlassSmall,
  mapPin,
  mapTrifold,
  morning,
  night,
  securityCamera,
  signOut,
  timer,
  upload,
  user,
  video,
  videoCamera,
  videoCard,
  warning,
  xCircle,
} as const;

export type IconName = keyof typeof ICONS;
