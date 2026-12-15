module.exports = async (req, res) => {
          const ALLOWED_ROUTES = new Set(["NG", "GN", "NS", "SN", "DG", "GD", "NB", "BN"]);
          const ALLOWED_VEHICLE_CLASSES = new Set([
                      "A0", "A1", "A2", "A3",
                      "V1", "V2", "V3", "V4",
                      "VR1", "VR2", "VR3", "VR4",
                      "C1", "MOTO", "CARGO",
                    ]);
          const GROUP_LABEL = { CCA: "Inside cabin", PPE: "External cabin", PLA: "Single seat", STE: "Suite" };
          const GROUP_ORDER = ["PLA", "CCA", "PPE", "STE"];

          res.setHeader("Access-Control-Allow-Origin", "*");
          res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");

          if (req.method === "OPTIONS") { res.status(200).end(); return; }

          const { route, date, vehicleClass } = req.query;
          if (!route || !date || !ALLOWED_ROUTES.has(route)) {
                      res.status(400).json({ error: "missing or invalid route/date" });
                      return;
          }

          const vehicleIncluded = Boolean(vehicleClass && ALLOWED_VEHICLE_CLASSES.has(vehicleClass));
          const vehicleParam = vehicleIncluded
            ? "&vehicles=" + encodeURIComponent("class:" + vehicleClass + "|quantity:1")
                      : "";

          const baseParams =
                      "?lang=en&hasResidentFare=false&routeCode=" + encodeURIComponent(route) +
                      "&departureDate=" + encodeURIComponent(date) +
                      "&nadults=1&nChildren=0&nInfants=0&nDogs=0&nSmallPets=0&direction=&priceAllOffers=true&isReturn=false" +
                      vehicleParam;

          try {
                      const listUrl = "https://www.gnv.it/middleware/api/v4/sailing/available-per-day" + baseParams;
                      const listRes = await fetch(listUrl, { headers: { accept: "application/json" } });
                      if (!listRes.ok) {
                                    const body = await listRes.text().catch(() => "");
                                    res.status(502).json({ error: "gnv_unavailable", stage: "list", status: listRes.status, body: body.slice(0, 300) });
                                    return;
                      }
                      const sailings = await listRes.json();
                      const sailing = Array.isArray(sailings)
                        ? sailings.find((s) => (s.departureDate || "").slice(0, 10) === date)
                                    : null;
                      if (!sailing) {
                                    res.status(200).json({ groups: [] });
                                    return;
                      }

            const detailsUrl = "https://www.gnv.it/middleware/api/v4/sailing/details?sailingId=" + sailing.id + baseParams;
                      const detailsRes = await fetch(detailsUrl, { headers: { accept: "application/json" } });
                      if (!detailsRes.ok) {
                                    const body = await detailsRes.text().catch(() => "");
                                    res.status(502).json({ error: "gnv_unavailable", stage: "details", status: detailsRes.status, body: body.slice(0, 300) });
                                    return;
                      }
                      const details = await detailsRes.json();
                      const accommodations = Array.isArray(details.accommodations) ? details.accommodations : [];

            const groups = GROUP_ORDER.map((code) => {
                          const items = accommodations
                            .filter((a) => a.categories === code)
                            .map((a) => ({
                                              code: a.code,
                                              name: a.name,
                                              nbeds: a.nbeds,
                                              priceOffer: a.priceOffer,
                                              price: a.price,
                            }))
                            .sort((a, b) => a.priceOffer - b.priceOffer);
                          return { code, name: GROUP_LABEL[code] || code, items };
            }).filter((g) => g.items.length);

            res.status(200).json({
                          groups,
                          sailingId: sailing.id,
                          departureDate: sailing.departureDate,
                          vehicleIncluded,
            });
          } catch (e) {
                      res.status(502).json({ error: "gnv_unreachable", message: String(e && e.message || e) });
          }
};
