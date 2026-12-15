module.exports = async (req, res) => {
      const ALLOWED_ROUTES = new Set(["NG", "GN", "NS", "SN", "DG", "GD", "NB", "BN"]);
      const ALLOWED_VEHICLE_CLASSES = new Set(["A0", "A1", "A2", "V1", "V2", "V3", "V4", "VR1", "CARGO"]);
      const CATEGORY_LABEL = { CAB: "Cabin", SUI: "Suite", POL: "Single seat" };

      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");

      if (req.method === "OPTIONS") { res.status(200).end(); return; }

      const { route, date, vehicleClass } = req.query;
      if (!route || !date || !ALLOWED_ROUTES.has(route)) {
              res.status(400).json({ error: "missing or invalid route/date" });
              return;
      }

      let gnvUrl =
              "https://www.gnv.it/middleware/api/v4/sailing/available-per-day" +
              "?lang=en&hasResidentFare=false&routeCode=" + encodeURIComponent(route) +
              "&departureDate=" + encodeURIComponent(date) +
              "&nadults=1&nChildren=0&nInfants=0&nDogs=0&nSmallPets=0&direction=&priceAllOffers=true&isReturn=false";

      if (vehicleClass && ALLOWED_VEHICLE_CLASSES.has(vehicleClass)) {
              gnvUrl += "&vehicles=" + encodeURIComponent("class:" + vehicleClass + "|quantity:1");
      }

      try {
              const r = await fetch(gnvUrl, { headers: { accept: "application/json" } });
              if (!r.ok) { res.status(502).json({ error: "gnv_unavailable" }); return; }
              const sailings = await r.json();
              const sailing = Array.isArray(sailings)
                ? sailings.find((s) => (s.departureDate || "").slice(0, 10) === date)
                        : null;
              if (!sailing || !sailing.accommodationBestPrices) {
                        res.status(200).json({ categories: [] });
                        return;
              }
              const categories = sailing.accommodationBestPrices.map((c) => ({
                        code: c.code,
                        name: CATEGORY_LABEL[c.code] || c.name,
                        priceOffer: c.priceOffer,
                        price: c.price,
              }));
              res.status(200).json({
                        categories,
                        sailingId: sailing.id,
                        departureDate: sailing.departureDate,
                        vehicleIncluded: Boolean(vehicleClass && ALLOWED_VEHICLE_CLASSES.has(vehicleClass)),
              });
      } catch (e) {
              res.status(502).json({ error: "gnv_unreachable" });
      }
};
