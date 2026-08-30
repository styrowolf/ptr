import {
  StyleSheet,
  View,
  Image,
  Text,
  Touchable,
  TouchableOpacity,
  Modal,
  Platform,
  Pressable,
} from "react-native";
import * as MapLibreGL from "@maplibre/maplibre-react-native";
import { Dispatch, SetStateAction, useEffect, useMemo, useRef, useState } from "react";
import { ToplasApi } from "@/sdks/typescript";
import { Link, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { FontAwesome6, Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { ToplasAPICache, ToplasPreferences } from "@/app/storage";
import {
  getBounds,
  getPadding,
  MAP_PADDING,
  MAX_ZOOM,
  selectClosestFeature,
  selectedStopLayerStyle,
  stopLayerStyle,
} from "@/app/utils";
import * as turf from "@turf/turf";
import { ToplasDataProvider } from "@/app/provider";
import OnPressEvent from "@maplibre/maplibre-react-native/javascript/types/OnPressEvent";

// Will be null for most users (only Mapbox authenticates this way).
// Required on Android. See Android installation notes.
MapLibreGL.setAccessToken(null);

const styles = StyleSheet.create({
  page: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F5FCFF",
  },
  map: {
    flex: 1,
    alignSelf: "stretch",
  },
  overlay: {
    position: "absolute",
    top: 10,
    backgroundColor: "#ffffffcf",
    padding: 15,
    elevation: 10,
    borderRadius: 10,
    maxWidth: "90%",
    shadowRadius: 10,
    shadowColor: "black",
    shadowOpacity: 0.2,
  },
  overlayText: {
    fontSize: 16,
    fontFamily: Platform.select({ ios: "Menlo", android: "IBMPlexMono-R" }),
  },
});

function makeStopsGeojson(stops: ToplasApi.LineStop[]) {
  const geojson = turf.featureCollection(
    stops.map((stop, index) => {
      const point = turf.point(
        [stop.coordinates.x, stop.coordinates.y],
        { stopName: stop.stopName, direction: stop.direction, index: index, selected: false },
        { id: stop.stopCode },
      );
      return point;
    }),
  );
  return geojson;
}

function makeBusesGeojson(buses: ToplasApi.LiveBus[]) {
  const geojson = turf.featureCollection(
    buses.map((bus, index) => {
      const point = turf.point(
        [bus.lastLocation.x, bus.lastLocation.y],
        { vehicleDoorNo: bus.vehicleDoorNo, routeCode: bus.routeCode, index: index, selected: false },
        { id: bus.vehicleDoorNo },
      );
      return point;
    }),
  );
  return geojson;
}


export default function LineMapPage() {
  const { code, routeCode } = useLocalSearchParams();

  const lineInfo: ToplasApi.LineInfo = ToplasAPICache.getLineInfo(
    code as string,
  )!;
  const routeStops = lineInfo.routes.find(
    (e) => e.routeCode == routeCode,
  )!.stops;
  const mapRef = useRef<MapLibreGL.MapViewRef | null>();
  const bounds = getBounds(routeStops);

  const [liveLine, setLiveLine] = useState<ToplasApi.LiveBus[]>(
    ToplasAPICache.getLiveBuses(code as string) ?? [],
  );
  const [lastTappedStopIndex, setLastTappedStopIndex] = useState<number | null>(
    null,
  );
  const [geojson, setGeojson] = useState(makeStopsGeojson(routeStops));
  const [liveBusesGeojson, setLiveBusesGeojson] = useState(makeBusesGeojson(liveLine));
  const [tappedBus, setTappedBus] = useState<string | null>(null);

  useEffect(() => {
    function getLiveData() {
      ToplasDataProvider.getLiveBusesOnLine(code as string).then((val) => {
        ToplasAPICache.setLiveBuses(code as string, val);
        setLiveLine(val);
        setLiveBusesGeojson(makeBusesGeojson(val))
      });
    }

    const id = setInterval(getLiveData, 20000);
    return () => clearInterval(id);
  }, []);

  return (
    <View style={styles.page}>
      <Stack.Screen
        options={{
          title: `${code}`,
        }}
      />
      <MapLibreGL.MapView
        style={styles.map}
        logoEnabled={true}
        mapStyle={ToplasPreferences.getMapStyleUrl()}
        ref={(r) => (mapRef.current = r)}
      >
        <MapLibreGL.Camera
          maxZoomLevel={MAX_ZOOM}
          defaultSettings={{
            bounds,
            padding: getPadding(MAP_PADDING),
          }}
        />
        <MapLibreGL.UserLocation renderMode="native" />
        
        <MapMarkers
          routeCode={routeCode as string}
          geojson={geojson}
          setGeojson={setGeojson}
          liveBusesGeojson={liveBusesGeojson}
          setLiveBusesGeojson={setLiveBusesGeojson}
          lastTappedStopIndex={lastTappedStopIndex}
          setLastTappedStopIndex={setLastTappedStopIndex}
          tappedBus={tappedBus}
          setTappedBus={setTappedBus}
        />
        
      </MapLibreGL.MapView>
      {routeStops
          .filter((e, i) => i == lastTappedStopIndex)
          .map((e, i) => {
            return (
              <StopOverlay 
                onPress={() => {
                  setLastTappedStopIndex(null);
                  setGeojson(turf.featureCollection(geojson.features.map((f) => {
                      f.properties.selected = false;
                      return f;
                  })))
                }}
                key={`${e.stopCode}-${i}`}
                stop={e}
              />
            );
          })}
      {liveLine.filter((bus) =>  bus.vehicleDoorNo == tappedBus).map((e, i) => {
          return <BusOverlay key={`${e.vehicleDoorNo}-${i}`} bus={e} onPress={() => {
            setTappedBus(null);
            setLiveBusesGeojson(turf.featureCollection(liveBusesGeojson.features.map((f) => {
                f.properties.selected = false;
                return f;
            })))
          }} />;
        })}
    </View>
  );
}

type SetGeojsonType = Dispatch<SetStateAction<GeoJSON.FeatureCollection<GeoJSON.Point, {
    stopName: string;
    direction: string;
    index: number;
    selected: boolean;
}>>>

type SetBusGeojsonType = Dispatch<SetStateAction<GeoJSON.FeatureCollection<GeoJSON.Point, {
    vehicleDoorNo: string;
    index: number;
    selected: boolean;
    routeCode: string;
}>>>

type SetStopIndexType = Dispatch<SetStateAction<number | null>>
type SetTappedBusType = Dispatch<SetStateAction<string | null>>

function MapMarkers({
  routeCode,
  geojson,
  setGeojson,
  liveBusesGeojson,
  setLiveBusesGeojson,
  lastTappedStopIndex,
  setLastTappedStopIndex,
  tappedBus,
  setTappedBus,
}: {
  routeCode: string,
  geojson: GeoJSON.FeatureCollection<GeoJSON.Point, {
      stopName: string;
      direction: string;
      index: number;
      selected: boolean;
  }>,
  setGeojson: SetGeojsonType,
  liveBusesGeojson: GeoJSON.FeatureCollection<GeoJSON.Point, {
      vehicleDoorNo: string;
      index: number;
      selected: boolean;
      routeCode: string;
  }>,
  setLiveBusesGeojson: SetBusGeojsonType  
  lastTappedStopIndex: number | null,
  setLastTappedStopIndex: SetStopIndexType,
  tappedBus: string | null,
  setTappedBus: SetTappedBusType,

}) {
  return <>
          <MapLibreGL.ShapeSource
          id="stops"
          shape={geojson}
          hitbox={{ width: 44, height: 44 }}
          onPress={(e) => handleStopPress(e, tappedBus, setTappedBus, lastTappedStopIndex, setLastTappedStopIndex, liveBusesGeojson, setLiveBusesGeojson, geojson, setGeojson)}
        >
          <MapLibreGL.CircleLayer
            id="stopCircles"
            sourceID="stops"
            maxZoomLevel={20}
            minZoomLevel={0}
            style={stopLayerStyle}
            filter={["!", ["get", "selected"]]}
          />
          <MapLibreGL.CircleLayer 
            id="stopCirclesSelected"
            sourceID="stops"
            minZoomLevel={0}
            maxZoomLevel={20}
            style={selectedStopLayerStyle}
            filter={["get", "selected"]}
          />
        </MapLibreGL.ShapeSource>
        {/*@ts-ignore*/}
        <MapLibreGL.Images images={{ "tplsBusMarker": ToplasPreferences.getBusMarkerUrl() }}></MapLibreGL.Images>
        <MapLibreGL.ShapeSource id="liveBuses" shape={liveBusesGeojson} hitbox={{width: 16, height: 16}} onPress={(e) => handleBusPress(e, tappedBus, setTappedBus, lastTappedStopIndex, setLastTappedStopIndex, liveBusesGeojson, setLiveBusesGeojson, geojson, setGeojson)}> 
          <MapLibreGL.SymbolLayer
            id="liveBusesLayer"
            sourceID="liveBuses"
            style={{
              iconImage: "tplsBusMarker",
              iconSize: 0.3,
            }}
            filter={["all", ["!", ["get", "selected"]], ["==", ["get", "routeCode"], routeCode]]}
          />

          <MapLibreGL.SymbolLayer
            id="liveBusesLayerSelected"
            sourceID="liveBuses"
            style={{
              iconImage: "tplsBusMarker",
              iconSize: 0.3,
              iconOpacity: 0.7,
            }}
            filter={["all", ["get", "selected"], ["==", ["get", "routeCode"], routeCode]]}
          />
        </MapLibreGL.ShapeSource>
  </>
}

function handleBusPress(e: OnPressEvent, tappedBus: string | null, setTappedBus: SetTappedBusType, lastTappedStopIndex: number | null, setLastTappedStopIndex: SetStopIndexType, liveBusesGeojson: GeoJSON.FeatureCollection<GeoJSON.Point, { vehicleDoorNo: string; index: number; selected: boolean; routeCode: string }>, setLiveBusesGeojson: SetBusGeojsonType, geojson: GeoJSON.FeatureCollection<GeoJSON.Point, { stopName: string; direction: string; index: number; selected: boolean }>, setGeojson: SetGeojsonType) {
  const vehicleDoorNo = selectClosestFeature(e).properties?.vehicleDoorNo;
  if (vehicleDoorNo == tappedBus) {
    setTappedBus(null);
    setLiveBusesGeojson(turf.featureCollection(liveBusesGeojson.features.map((f) => { f.properties.selected = false; return f; })))
  } else {
    setTappedBus(vehicleDoorNo);
    setLiveBusesGeojson(turf.featureCollection(liveBusesGeojson.features.map((f) => {
      if (vehicleDoorNo == f.properties.vehicleDoorNo) {
        f.properties.selected = true;
      } else {
        f.properties.selected = false;
      }
      return f;
    })))
        // close stop overlay if it was open
    if (lastTappedStopIndex !== null) {
      setLastTappedStopIndex(null);
      setGeojson(turf.featureCollection(geojson.features.map((f) => { f.properties.selected = false; return f; })))
    }
  }
}

function handleStopPress(e: OnPressEvent, tappedBus: string | null, setTappedBus: SetTappedBusType, lastTappedStopIndex: number | null, setLastTappedStopIndex: SetStopIndexType, liveBusesGeojson: GeoJSON.FeatureCollection<GeoJSON.Point, { vehicleDoorNo: string; index: number; selected: boolean; routeCode: string }>, setLiveBusesGeojson: SetBusGeojsonType, geojson: GeoJSON.FeatureCollection<GeoJSON.Point, { stopName: string; direction: string; index: number; selected: boolean }>, setGeojson: SetGeojsonType) {
  const index = selectClosestFeature(e).properties?.index;
  if (index == lastTappedStopIndex) {
    setLastTappedStopIndex(null);
    setGeojson(turf.featureCollection(geojson.features.map((f) => { f.properties.selected = false; return f; })))
  } else {
    setLastTappedStopIndex(index);
    setGeojson(turf.featureCollection(geojson.features.map((f) => {
      index == f.properties.index 
      ? f.properties.selected = true 
      : f.properties.selected = false;
      return f;
    })))
    // close bus overlay if it was open
    if (tappedBus !== null) {
      setTappedBus(null);
      setLiveBusesGeojson(turf.featureCollection(liveBusesGeojson.features.map((f) => { f.properties.selected = false; return f; })))
    }
  }
}


function StopOverlay({
  stop,
  onPress,
}: {
  stop: ToplasApi.LineStop;
  onPress?: () => void;
}) {
  return (
      <View style={[styles.overlay]}>
        <TouchableOpacity onPress={onPress}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <MaterialCommunityIcons
              name="bus-stop"
              size={24}
              color="black"
              style={{ paddingRight: 10, }}
            />
            <Text style={styles.overlayText}>{stop.stopName}</Text>
          </View>
        </TouchableOpacity>
      </View>
  )
}

function BusOverlay({
  bus,
  onPress,
}: {
  bus: ToplasApi.LiveBus
  onPress?: () => void;
}) {
  return (
      <View style={[styles.overlay]}>
        <TouchableOpacity onPress={onPress}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <FontAwesome6 name="bus-simple" style={{ paddingRight: 10, }} size={16} />
            <Text style={styles.overlayText}>{bus.vehicleDoorNo} - {bus.lastLocationTime}</Text>
          </View>
        </TouchableOpacity>
      </View>
  )
}