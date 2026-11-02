import { MaterialIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import type { ComponentProps, PropsWithChildren } from "react";
import { ActivityIndicator, Pressable, Text, ViewStyle } from "react-native";
import { colors, radii } from "@/constants/theme";

type Props = PropsWithChildren<{
  icon?: ComponentProps<typeof MaterialIcons>["name"];
  disabled?: boolean;
  loading?: boolean;
  onPress: () => void | Promise<void>;
  style?: ViewStyle | ViewStyle[];
}>;

export const NeonButton = ({ children, icon, disabled, loading, onPress, style }: Props) => {
  return (
    <Pressable
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        {
          transform: [{ scale: pressed ? 0.98 : 1 }],
          opacity: pressed ? 0.9 : 1
        },
        style
      ]}
    >
        <LinearGradient
          colors={[colors.primary, colors.purple]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            minHeight: 56,
            paddingHorizontal: 32,
            borderRadius: radii.md,
            borderCurve: "continuous",
            alignItems: "center",
            justifyContent: "center",
            flexDirection: "row",
            gap: 8,
            opacity: disabled ? 0.5 : 1
          }}
        >
          {loading ? (
            <ActivityIndicator color="#002022" />
          ) : (
            <>
              {icon ? <MaterialIcons name={icon} size={23} color="#002022" /> : null}
              <Text style={{ color: "#002022", fontWeight: "800", fontSize: 16 }}>{children}</Text>
            </>
          )}
        </LinearGradient>
    </Pressable>
  );
};
