const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json; charset=utf-8",
};

export const onRequest = async ({ request }: { request: Request }) => {
  if (request.method === "OPTIONS") return new Response(null, { headers });

  const userId = new URL(request.url).searchParams.get("userId")?.trim();
  if (!userId || !/^\d+$/.test(userId)) {
    return Response.json({ error: "A valid Roblox user ID is required." }, { status: 400, headers });
  }

  try {
    const response = await fetch(
      `https://thumbnails.roblox.com/v1/users/avatar-3d?userId=${encodeURIComponent(userId)}`,
      { headers: { Accept: "application/json" } }
    );
    if (!response.ok) {
      return Response.json(
        { error: "Roblox 3D avatar retrieval is unavailable for this account right now." },
        { status: 502, headers }
      );
    }

    const data = await response.json() as { url?: string; state?: string };
    if (!data.url) {
      return Response.json(
        { error: "Roblox did not provide a 3D avatar model for this user." },
        { status: 404, headers }
      );
    }

    const modelResponse = await fetch(data.url, { headers: { Accept: "application/json" } });
    if (!modelResponse.ok) throw new Error("Could not retrieve the Roblox 3D avatar model.");
    const model = await modelResponse.json();

    return Response.json({ state: data.state ?? "Completed", model }, { headers });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Roblox 3D avatar retrieval failed." },
      { status: 502, headers }
    );
  }
};
