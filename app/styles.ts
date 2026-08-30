import { Platform, StyleSheet } from "react-native";

const styles = StyleSheet.create({
    t16: {
        fontSize: 16,
        fontFamily: Platform.select({ ios: "Menlo", android: "IBMPlexMono-R" }),
    },
    t16i: {
        fontSize: 16,
        fontFamily: Platform.select({ ios: "Menlo", android: "IBMPlexMono-RI" }),
        fontStyle: Platform.select({ ios: "italic", android: "normal"}),
    },
    t20b: {
        fontSize: 20,
        fontFamily: Platform.select({ ios: "Menlo", android: "IBMPlexMono-B" }),
        fontWeight: Platform.select({ ios: "bold", android: "normal" }),
    },
    t24b: {
        fontSize: 24,
        fontFamily: Platform.select({ ios: "Menlo", android: "IBMPlexMono-B" }),
        fontWeight: Platform.select({ ios: "bold", android: "normal" }),
    },
    screenTitle: {
        fontSize: 24,
        fontFamily: Platform.select({ ios: "Menlo", android: "IBMPlexMono-BI" }),
        fontWeight: Platform.select({ ios: "bold", android: "normal" }),
        fontStyle: Platform.select({ ios: "italic", android: "normal"}),
    },
});

export default styles;