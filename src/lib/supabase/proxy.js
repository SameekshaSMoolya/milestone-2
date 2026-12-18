import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";

export async function updateSession(request) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({
    request,
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },

        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });

          response = NextResponse.next({
            request,
          });

          cookiesToSet.forEach(
            ({ name, value, options }) => {
              response.cookies.set(name, value, options);
            }
          );
        },
      },
    }
  );

  const { data, error } =
    await supabase.auth.getClaims();

  const isAuthenticated =
    !error && Boolean(data?.claims?.sub);

  const pathname = request.nextUrl.pathname;

  const isPublicRoute =
    pathname === "/login" ||
    pathname === "/register" ||
    pathname.startsWith("/auth/");

  const isApiRoute =
    pathname.startsWith("/api/");

  function redirectWithCookies(path) {
    const url = request.nextUrl.clone();

    url.pathname = path;
    url.search = "";

    const redirectResponse =
      NextResponse.redirect(url);

    response.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie);
    });

    redirectResponse.headers.set(
      "Cache-Control",
      "private, no-store"
    );

    return redirectResponse;
  }

  if (
    !isAuthenticated &&
    !isPublicRoute &&
    !isApiRoute
  ) {
    return redirectWithCookies("/login");
  }

  if (
    isAuthenticated &&
    (
      pathname === "/login" ||
      pathname === "/register"
    )
  ) {
    return redirectWithCookies("/dashboard");
  }

  response.headers.set(
    "Cache-Control",
    "private, no-store"
  );

  return response;
}
