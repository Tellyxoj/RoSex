interface Env {}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json; charset=utf-8",
};

export const onRequest: PagesFunction<Env> = async ({ request }) => {
  if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const username = new URL(request.url).searchParams.get("username")?.trim();
  if (!username || username.length > 20 || !/^[A-Za-z0-9_]+$/.test(username)) {
    return Response.json({ error: "Enter a valid Roblox username." }, { status: 400, headers: corsHeaders });
  }

  try {
    const lookup = await fetch("https://users.roblox.com/v1/usernames/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ usernames: [username], excludeBannedUsers: false }),
    });
    if (!lookup.ok) throw new Error("Roblox username lookup is temporarily unavailable.");
    const lookupData = await lookup.json() as { data?: Array<{ id: number; name: string; displayName: string }> };
    const user = lookupData.data?.[0];
    if (!user) return Response.json({ error: "Roblox username not found." }, { status: 404, headers: corsHeaders });

    const [avatarResponse, thumbResponse] = await Promise.all([
      fetch(`https://avatar.roblox.com/v4/avatar/users/${user.id}`),
      fetch(`https://thumbnails.roblox.com/v1/users/avatar?userIds=${user.id}&size=420x420&format=Png&isCircular=false`),
    ]);
    if (!avatarResponse.ok) throw new Error("Could not retrieve this user's avatar configuration.");
    const avatar = await avatarResponse.json();
    const thumbData = thumbResponse.ok ? await thumbResponse.json() as { data?: Array<{ imageUrl?: string; state?: string }> } : null;
    return Response.json({
      user: { id: user.id, username: user.name, displayName: user.displayName },
      avatar,
      thumbnail: thumbData?.data?.[0]?.imageUrl ?? null,
    }, { headers: corsHeaders });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Roblox avatar lookup failed." }, { status: 502, headers: corsHeaders });
  }
};
