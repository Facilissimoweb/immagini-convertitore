export const generateSmartFilename = async (base64Data: string, mimeType: string): Promise<string> => {
  try {
    const response = await fetch('/api/generate-filename', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ base64Data, mimeType }),
    });

    if (!response.ok) {
      throw new Error(`API error: ${response.status}`);
    }

    const data = await response.json();
    return data.filename || "immagine-processata";
  } catch (error) {
    console.error("Error generating filename:", error);
    return "immagine-processata";
  }
};
