import React, { useEffect, useState } from 'react';
import { GeoJSON } from 'react-leaflet';

// Helper function to split MultiPolygon into individual Polygons
function multiPolygonToPolygons(multiPolygon) {
  if (multiPolygon.geometry.type !== 'MultiPolygon') return [multiPolygon];

  return multiPolygon.geometry.coordinates.map((coords, index) => ({
    type: "Feature",
    properties: { ...multiPolygon.properties, _splitIndex: index },
    geometry: {
      type: "Polygon",
      coordinates: coords
    }
  }));
}

const GeoJSONLayer = ({ url, data, styleOptions = {}, colorByZone = false }) => {
  const [geoData, setGeoData] = useState(data || null);

  // Only fetch if 'data' prop is not provided
  useEffect(() => {
    if (data) {
      setGeoData(data);
      return;
    }
    if (!url) return;

    fetch(url)
      .then(response => {
        if (!response.ok) throw new Error("File not found");
        return response.json();
      })
      .then(fetchedData => setGeoData(fetchedData))
      .catch(error => console.error("Error loading GeoJSON:", error));
  }, [url, data]);

  // Pre-defined array of distinct colors for Zones (Fallback)
  const zoneColors = {
    'Shamshabad': '#ec4899',
    'Secunderabad': '#8b5cf6',
    'Khairatabad': '#10b981',
    'Rajendranagar': '#3b82f6',
    'Golconda': '#f59e0b',
    'Charminar': '#ef4444',
    'Default': '#808080'
  };

  const onEachFeature = (feature, layer) => {
    if (feature.properties) {
      let desc = feature.properties.Description || "";
      const getVal = (key) => {
        const regex = new RegExp(`<td[^>]*>\\s*${key}\\s*<\\/td>\\s*<td[^>]*>\\s*([^<]+)\\s*<\\/td>`, "i");
        const match = desc.match(regex);
        return match ? match[1].trim() : null;
      };

      const wardName = getVal("Ward_Name") || feature.properties.Name || "Unknown Ward";
      const zoneName = getVal("Zone_Name") || feature.properties.Zone_Name || "Unknown Zone";

      // Show a clean popup with Ward and Zone
      layer.bindPopup(`<b>Ward:</b> ${wardName}<br/><b>Zone:</b> ${zoneName}`);

      // Store the original style to restore on mouseout
      let originalStyle = {};
      if (typeof styleOptions === 'function') {
        originalStyle = styleOptions(feature);
      } else {
        originalStyle = styleOptions;
      }

      layer.on({
        mouseover: (e) => {
          const hoverLayer = e.target;
          hoverLayer.setStyle({ weight: 3, color: '#333', fillOpacity: 0.6 });
          if (hoverLayer.bringToFront) hoverLayer.bringToFront();
        },
        mouseout: (e) => {
          const hoverLayer = e.target;
          hoverLayer.setStyle(originalStyle);
        }
      });
    }
  };

  if (!geoData) return null;

  const processedData = {
    ...geoData,
    features: geoData.features.flatMap(feature =>
      feature.geometry.type === 'MultiPolygon' ? multiPolygonToPolygons(feature) : [feature]
    )
  };

  return (
    <GeoJSON
      data={processedData}
      style={(feature) => {
        // 1. If styleOptions is a function, use it directly (Dynamic coloring from App.js)
        if (typeof styleOptions === 'function') {
          return styleOptions(feature);
        }

        // 2. Fallback to original colorByZone logic
        if (colorByZone) {
          let desc = feature.properties.Description || "";
          const match = desc.match(/<td[^>]*>\s*Zone_Name\s*<\/td>\s*<td[^>]*>\s*([^<]+)\s*<\/td>/i);
          const zoneName = match ? match[1].trim() : "Default";

          return {
            fillColor: zoneColors[zoneName] || zoneColors['Default'],
            fillOpacity: 0.3,
            weight: 1,
            color: '#444',
            ...styleOptions
          };
        }

        // 3. Fallback to default behavior
        return {
          fillColor: 'transparent',
          fillOpacity: 0,
          weight: 1,
          color: '#999',
          ...styleOptions
        };
      }}
      onEachFeature={onEachFeature}
    />
  );
};

export default GeoJSONLayer;