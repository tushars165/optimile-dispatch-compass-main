// @ts-nocheck -- imported prototype code; strict-mode fixes pending
import { clockTime, type StopView } from '../api/operations';
import { useState } from 'react';
import { StopMarker, Stop } from './StopMarker';
import { AlertTriangle } from 'lucide-react';

interface MapCanvasProps {
  routeId: string;
  stops: StopView[];
  onStopHover: (stopId: string | null) => void;
  onStopClick?: (stopId: string) => void;
  hoveredStop: string | null;
}

export function MapCanvas({ stops: liveStops, onStopHover, onStopClick, hoveredStop }: MapCanvasProps) {
  // Schematic layout: stops placed along a serpentine path in sequence
  // order (no geocoding / map tiles are connected yet)
  const n = Math.max(liveStops.length - 1, 1);
  const stops: Stop[] = liveStops.map((s, i) => ({
    id: s.id,
    sequenceNumber: s.sequence,
    x: Math.round(80 + (i / n) * 1040),
    y: Math.round(325 + 200 * Math.sin((i / n) * Math.PI * 2.5)),
    status: s.status === 'completed' ? 'Completed' : s.status === 'failed' ? 'Failed' : s.atRisk || s.breached ? 'At Risk' : 'Pending',
    customerId: s.customer_ref ?? '',
    customerName: s.customer_name,
    slaWindow: `${clockTime(s.sla_start)}-${clockTime(s.sla_end)}`,
    delay: Math.max(s.projectedLateness ?? 0, 0),
    isVIP: s.delivery?.priority === 'vip',
    ...(s.failure_reason || s.risk_note ? { riskNote: s.failure_reason ?? s.risk_note } : {}),
  }));

  // Driver sits just past the last completed / failed stop
  const lastDone = [...stops].reverse().find((s) => s.status === 'Completed' || s.status === 'Failed');
  const nextStop = stops.find((s) => s.status === 'Pending' || s.status === 'At Risk');
  const driverPosition = lastDone && nextStop
    ? { x: (lastDone.x * 2 + nextStop.x) / 3, y: (lastDone.y * 2 + nextStop.y) / 3 }
    : (lastDone ?? nextStop ?? { x: 80, y: 325 });

  // Traffic / disruption zones need a traffic feed, which isn't connected
  const disruptionZones: { x: number; y: number; width: number; height: number; label: string; severity: string }[] = [];

  // Generate route path
  const generateRoutePath = () => {
    const pathPoints = stops.map(stop => `${stop.x},${stop.y}`).join(' ');
    return pathPoints;
  };

  // Split path into completed and remaining
  const completedStops = stops.filter(s => s.status === 'Completed' || s.status === 'Failed');
  const remainingStops = stops.filter(s => s.status === 'Pending' || s.status === 'At Risk');

  const generateCompletedPath = () => {
    return completedStops.map(stop => `${stop.x},${stop.y}`).join(' ');
  };

  const generateRemainingPath = () => {
    // Include the last completed stop to connect
    const lastCompleted = completedStops[completedStops.length - 1];
    const allPoints = lastCompleted ? [lastCompleted, ...remainingStops] : remainingStops;
    return allPoints.map(stop => `${stop.x},${stop.y}`).join(' ');
  };

  return (
    <div className="w-full h-full bg-slate-100 relative overflow-hidden">
      {/* Simulated Map Background */}
      <svg 
        className="w-full h-full" 
        viewBox="0 0 1200 650"
        style={{ 
          background: 'linear-gradient(to bottom, #f8fafc 0%, #e2e8f0 100%)'
        }}
      >
        {/* Grid lines for map effect */}
        <defs>
          <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#cbd5e1" strokeWidth="0.5" opacity="0.3"/>
          </pattern>
        </defs>
        <rect width="1200" height="650" fill="url(#grid)" />

        {/* Simulated streets/roads */}
        <line x1="100" y1="600" x2="1100" y2="150" stroke="#94a3b8" strokeWidth="8" opacity="0.3" />
        <line x1="150" y1="150" x2="1150" y2="550" stroke="#94a3b8" strokeWidth="6" opacity="0.3" />
        <line x1="400" y1="100" x2="400" y2="600" stroke="#94a3b8" strokeWidth="5" opacity="0.2" />
        <line x1="800" y1="100" x2="800" y2="600" stroke="#94a3b8" strokeWidth="5" opacity="0.2" />

        {/* Disruption Zones */}
        {disruptionZones.map((zone, index) => (
          <g key={index}>
            <rect
              x={zone.x}
              y={zone.y}
              width={zone.width}
              height={zone.height}
              fill={zone.severity === 'critical' ? '#fee2e2' : '#fed7aa'}
              stroke={zone.severity === 'critical' ? '#ef4444' : '#f97316'}
              strokeWidth="2"
              strokeDasharray="4 4"
              opacity="0.4"
              rx="8"
            />
            <text
              x={zone.x + zone.width / 2}
              y={zone.y + zone.height / 2}
              textAnchor="middle"
              dominantBaseline="middle"
              className="text-xs"
              fill={zone.severity === 'critical' ? '#991b1b' : '#9a3412'}
              fontWeight="600"
            >
              {zone.label}
            </text>
          </g>
        ))}

        {/* Completed Route Path */}
        <polyline
          points={generateCompletedPath()}
          fill="none"
          stroke="#10b981"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.8"
        />

        {/* Remaining Route Path */}
        <polyline
          points={generateRemainingPath()}
          fill="none"
          stroke="#94a3b8"
          strokeWidth="3"
          strokeDasharray="8 4"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.6"
        />

        {/* Driver Current Position */}
        <g>
          {/* Pulse effect */}
          <circle
            cx={driverPosition.x}
            cy={driverPosition.y}
            r="20"
            fill="#3b82f6"
            opacity="0.2"
          >
            <animate
              attributeName="r"
              from="15"
              to="25"
              dur="1.5s"
              repeatCount="indefinite"
            />
            <animate
              attributeName="opacity"
              from="0.4"
              to="0"
              dur="1.5s"
              repeatCount="indefinite"
            />
          </circle>
          
          {/* Driver marker */}
          <circle
            cx={driverPosition.x}
            cy={driverPosition.y}
            r="10"
            fill="#3b82f6"
            stroke="white"
            strokeWidth="3"
          />
          
          {/* Direction indicator */}
          <path
            d={`M ${driverPosition.x} ${driverPosition.y - 10} L ${driverPosition.x + 4} ${driverPosition.y - 4} L ${driverPosition.x} ${driverPosition.y - 6} L ${driverPosition.x - 4} ${driverPosition.y - 4} Z`}
            fill="white"
          />
        </g>
      </svg>

      {/* Stop Markers Overlay */}
      <div className="absolute inset-0 pointer-events-none">
        {stops.map((stop) => (
          <div 
            key={stop.id}
            className="pointer-events-auto"
            style={{
              position: 'absolute',
              left: `${(stop.x / 1200) * 100}%`,
              top: `${(stop.y / 650) * 100}%`,
              transform: 'translate(-50%, -50%)'
            }}
          >
            <StopMarker
              stop={stop}
              isHovered={hoveredStop === stop.id}
              onHover={() => onStopHover(stop.id)}
              onLeave={() => onStopHover(null)}
              onClick={() => onStopClick?.(stop.id)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
