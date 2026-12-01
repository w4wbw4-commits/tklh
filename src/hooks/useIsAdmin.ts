import { useQuery } from "@tanstack/react-query";
import { usersService } from "@/domain";

/**
 * Admin status comes only from the database role check. It decides which links
 * are shown; every admin screen and admin data is still gated on the server.
 */
export const useIsAdmin = (user: { id: string } | null | undefined): boolean => {
  const { data } = useQuery({
    queryKey: ["is-admin", user?.id ?? null],
    queryFn: () => usersService.hasRole(user!.id, "admin"),
    enabled: Boolean(user?.id),
    staleTime: 5 * 60 * 1000,
  });
  return Boolean(user?.id && data);
};
