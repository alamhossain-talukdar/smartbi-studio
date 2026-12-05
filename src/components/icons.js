// Explicit icon map for icons referenced by name (keeps the bundle tree-shaken).
import {
  BarChart3, BarChartHorizontal, BarChartBig, LineChart, AreaChart, PieChart, Donut, ScatterChart, CircleDot, Radar, Target,
  ChartColumnBig, Gauge, Table, Grid3x3, Shirt, TrendingUp, TrendingDown, Boxes, Users, Landmark, Crown, CalendarRange, Activity,
  Database, Sigma, Factory, ShieldAlert, GitCompare, Lightbulb,
} from 'lucide-react';

export const ICONS = {
  BarChart3, BarChartHorizontal, BarChartBig, LineChart, AreaChart, PieChart, Donut, ScatterChart, CircleDot, Radar, Target,
  ChartColumnBig, Gauge, Table, Grid3x3, Shirt, TrendingUp, TrendingDown, Boxes, Users, Landmark, Crown, CalendarRange, Activity,
  Database, Sigma, Factory, ShieldAlert, GitCompare, Lightbulb,
};

export const iconByName = (name, fallback = BarChart3) => ICONS[name] || fallback;
