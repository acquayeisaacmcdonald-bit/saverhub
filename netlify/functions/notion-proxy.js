// netlify/functions/notion-proxy.js
// This function fetches products from your private Notion database
// Your Notion API key stays safe on the server (never exposed to visitors)

exports.handler = async (event) => {
  // CORS headers - allows your website to call this function
  const headers = {
    'Access-Control-Allow-Origin': 'https://saverhub.crisolghana.com',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json'
  };

  // Handle preflight OPTIONS request (browser security check)
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers };
  }

  // Only allow GET requests
  if (event.httpMethod !== 'GET') {
    return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  // Get API keys from environment variables (set in Netlify dashboard)
  const NOTION_API_KEY = process.env.NOTION_API_KEY;
  const DATABASE_ID = process.env.NOTION_DATABASE_ID;

  // Check if keys are configured
  if (!NOTION_API_KEY || !DATABASE_ID) {
    console.error('Missing environment variables: NOTION_API_KEY or NOTION_DATABASE_ID');
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'Server configuration error' }) };
  }

  try {
    // Query Notion database for products with "Completed" video status
    const response = await fetch(`https://api.notion.com/v1/databases/${DATABASE_ID}/query`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${NOTION_API_KEY}`,
        'Notion-Version': '2022-06-28',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        filter: {
          property: "Video Status",
          select: { equals: "Completed" }
        },
        sorts: [{ property: "Date Added", direction: "descending" }]
      })
    });

    // Handle Notion API errors
    if (!response.ok) {
      const errorText = await response.text();
      console.error('Notion API error:', response.status, errorText);
      return { statusCode: response.status, headers, body: JSON.stringify({ error: 'Notion API error' }) };
    }

    const data = await response.json();
    
    // Transform Notion data into clean product objects for your website
    const products = data.results.map(page => {
      const props = page.properties;
      return {
        id: page.id,
        name: props["Product Name"]?.title?.[0]?.text?.content || "Unnamed Product",
        niche: props.Niche?.select?.name || "Uncategorized",
        platform: props.Platform?.select?.name || "Marketplace",
        price: props.Price?.number || 0,
        originalPrice: props["Original Price"]?.number || 0,
        discount: props["Original Price"]?.number ? 
          Math.round(((props["Original Price"].number - (props.Price?.number || 0)) / props["Original Price"].number) * 100) : 0,
        imageUrl: props["Product Image"]?.url || "",
        videoUrl: props["Video URL"]?.url || "",
        affiliateLink: props["Affiliate Link"]?.url || "#"
      };
    });

    // Return products as JSON
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify(products)
    };
  } catch (error) {
    console.error('Function error:', error);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: 'Internal server error' })
    };
  }
};