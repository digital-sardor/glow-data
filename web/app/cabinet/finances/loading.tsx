import { Skeleton } from "../../../components/ui/skeleton";

/* Каркас «Финансов» на медленной сети (G-009): плитки и график той же формы, а не старый экран без отклика. */
export default function Loading() { return <Skeleton kind="finances" />; }
