/**
 * Minimal `declare module 'jsts'` shim covering exactly what
 * scripts/lib/basemap-valid.ts, scripts/build/territory-clip-chgis-by-tan.ts and
 * scripts/validate/territory.ts use (jsts 2.7.1, default-import style).
 */
declare module 'jsts' {
  export interface JstsCoordinate {
    x: number;
    y: number;
  }

  export interface JstsGeometry {
    buffer(distance: number, quadrantSegments?: number): JstsGeometry;
    difference(other: JstsGeometry): JstsGeometry;
    intersection(other: JstsGeometry): JstsGeometry;
    intersects(other: JstsGeometry): boolean;
    union(other: JstsGeometry): JstsGeometry;
    getArea(): number;
    isEmpty(): boolean;
    getGeometryType(): string;
    getEnvelopeInternal(): JstsEnvelope;
  }

  export interface JstsEnvelope {
    intersects(other: JstsEnvelope): boolean;
  }

  export interface JstsValidationError {
    getMessage(): string;
    getCoordinate(): JstsCoordinate;
  }

  export interface JstsIsValidOp {
    isValid(): boolean;
    getValidationError(): JstsValidationError | null;
  }

  const jsts: {
    io: {
      GeoJSONReader: new () => {
        read(geojson: unknown): JstsGeometry;
      };
      GeoJSONWriter: new () => {
        write(geometry: JstsGeometry): unknown;
      };
    };
    operation: {
      valid: {
        IsValidOp: new (geometry: JstsGeometry) => JstsIsValidOp;
      };
    };
  };

  export default jsts;
}
