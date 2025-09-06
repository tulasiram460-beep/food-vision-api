const express = require("express");
const cors = require("cors");
const OpenAI = require("openai");
require("dotenv").config({ path: require("path").join(__dirname, ".env") });

if (!process.env.OPENAI_API_KEY) {
  console.error("OPENAI_API_KEY missing; check .env or host env vars");
  process.exit(1);
}

const app = express();
app.use(cors()); // allows app to call the API
app.use(express.json({ limit: "15mb" }));

// simple health check
app.get("/health", (_, res) => res.send("ok"));

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// Strict response shape so flutter gets clean numbers
const schema = {
  name: "FoodScan",
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      food_name: { type: "string" },
      confidence: { type: "number" },
      portion_guess_g: { type: "number" },
      calories_kcal: { type: "number" },
      per_100g_kcal: { type: "number" },
      macros_g: {
        type: "object",
        additionalProperties: false,
        properties: {
          carbs: { type: "number" },
          fat: { type: "number" },
          protein: { type: "number" },
        },
      },
      notes: { type: "string" },
    },
    required: ["food_name", "confidence", "calories_kcal"],
  },
};

app.post("/vision/food", async (req, res) => {
  try {
    const { image_base64 } = req.body;
    if (!image_base64) {
      return res.status(400).json({ error: "image_base64 required" });
    }
    const dataUrl = `data:image/jpeg;base64,${image_base64}`;

    const messages = [
      {
        role: "user",
        content: [
          {
            type: "text",
            text: "You are a nutrition estimator. If it's a dish, identify it and estimate portion (grams) and calories for the visible portion. If it's a nutrition label, read calories and serving size. Return only the fields required by the provided JSON schema.",
          },
          {
            type: "image_url",
            image_url: { url: dataUrl },
          },
        ],
      },
    ];

    const resp = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages: messages,
      response_format: { type: "json_object" },
    });

    const out = resp.choices[0].message.content;
    return res.json(JSON.parse(out));
  } catch (err) {
    if (err.response) {
      console.error(
        "OpenAI API Error:",
        JSON.stringify(err.response.data, null, 2)
      );
    } else {
      console.error("Server Error:", err.message || err);
    }
    return res.status(500).json({ error: "vision_failed" });
  }
});

const port = process.env.PORT || 8080;
app.listen(port, () => {
  console.log(`Food Vision API running on http://localhost:${port}`);
});