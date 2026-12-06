import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { SURVEY_SETTINGS } from "@/design/survey";
import { FOUNDER_TEXT } from "@/design/founders";
import { fetchIsStaffAccount, fetchMySeat, fetchSeatsLeft } from "@/lib/survey/api";
import { useTx } from "./parts";

/** Slim dashboard banner for signed-in customers without a founding membership, while memberships remain. */
export const FoundingBanner = ({ userId }: { userId: string }) => {
  const { tx } = useTx();
  const n = SURVEY_SETTINGS.seats;
  const seat = useQuery({ queryKey: ["founding-seat", userId], queryFn: () => fetchMySeat(userId) });
  const staff = useQuery({ queryKey: ["founding-staff", userId], queryFn: () => fetchIsStaffAccount(userId) });
  const left = useQuery({ queryKey: ["founding-seats-left"], queryFn: fetchSeatsLeft, staleTime: 60_000 });
  if (!seat.isSuccess || !staff.isSuccess || !left.isSuccess) return null;
  if (seat.data || staff.data || left.data <= 0) return null;
  const showLeft = n - left.data >= SURVEY_SETTINGS.publicCounterFrom;
  return (
    <div className="sv-banner" data-testid="founding-banner">
      <span>{tx(FOUNDER_TEXT.bannerTitle, { n })}{showLeft && <small>{tx(FOUNDER_TEXT.left, { left: left.data, n })}</small>}</span>
      <Link to="/survey/seat">{tx(FOUNDER_TEXT.bannerCta)}</Link>
    </div>
  );
};
